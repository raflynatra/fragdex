import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { content, matches, matchPlayers } from "@/db/schema"
import { normalizeMatch } from "@/worker/normalize/normalize"
import { storeRawMatch } from "@/worker/normalize/raw-store"
import { getActLabel, getContentName, getMainAgentIds, refreshContentIfStale } from "./cache"

const fixturesDir = path.resolve(__dirname, "../../tests/fixtures")
const matchesFixturePath = path.join(fixturesDir, "henrikdev/matches-v4.json")
const contentFixtureDir = path.join(fixturesDir, "valorant-api")
// tests/ is gitignored, so recorded fixtures are absent in CI; the fixture tests skip then.
const hasFixtures = existsSync(matchesFixturePath) && existsSync(path.join(contentFixtureDir, "seasons.json"))

interface FixtureMatch {
  metadata: { match_id: string; queue: { id: string }; season: { id: string } }
  players: { agent: { id: string; name: string } }[]
}

const endpointFiles: Record<string, string> = {
  "/v1/agents": "agents.json", "/v1/maps": "maps.json", "/v1/competitivetiers": "competitivetiers.json",
  "/v1/weapons": "weapons.json", "/v1/seasons": "seasons.json",
}

/** A fetch that serves `bodies` by endpoint path, counts calls, and can be made to fail. */
function fakeFetch(bodies: Record<string, unknown>, { failing = false } = {}) {
  return vi.fn(async (input: string | URL | Request) => {
    if (failing) return new Response("down", { status: 503 })
    const endpointPath = new URL(String(input)).pathname
    return Response.json(bodies[endpointPath])
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>
}

function newDb() {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  return db
}

const smallContent = (agentName = "Jett") => ({
  "/v1/agents": { data: [{ uuid: "agent-1", displayName: agentName, displayIcon: "https://media.valorant-api.com/a.png" }] },
  "/v1/maps": { data: [{ uuid: "map-1", displayName: "Ascent", listViewIcon: null, splash: null }] },
  "/v1/competitivetiers": { data: [{ tiers: [{ tier: 12, tierName: "GOLD 1", color: "d4af37ff", smallIcon: "s", largeIcon: "l" }] }] },
  "/v1/weapons": { data: [{ uuid: "weapon-1", displayName: "Vandal", displayIcon: "d", killStreamIcon: "k", category: "Rifle" }] },
  "/v1/seasons": {
    data: [
      { uuid: "episode-1", displayName: "V26", type: null, parentUuid: null },
      { uuid: "act-1", displayName: "ACT VI", type: "EAresSeasonType::Act", parentUuid: "episode-1" },
    ],
  },
})

function insertMatch(db: ReturnType<typeof newDb>, matchId: string, gameVersion: string, startedAt: number, agentId: string, seasonId = "act-1") {
  db.insert(matches).values({ matchId, queueId: "competitive", seasonId, gameVersion, startedAt, roundsPlayed: 20 }).run()
  db.insert(matchPlayers).values({
    matchId, puuid: "puuid-1", riotId: "A#1", teamId: "Red", agentId,
    score: 1, kills: 1, deaths: 1, assists: 1, headshots: 0, bodyshots: 0, legshots: 0, damageDealt: 1, damageReceived: 1,
  }).run()
}

describe("refreshContentIfStale", () => {
  it("fetches into the content table, labels the Act, and stamps the game_version", async () => {
    const db = newDb()
    insertMatch(db, "m1", "v1", 1, "agent-1")
    const result = await refreshContentIfStale(db, fakeFetch(smallContent()))
    expect(result.refreshed).toBe(true)
    expect(db.select().from(content).all().find((row) => row.kind === "tier")?.extra).toEqual({ color: "d4af37ff" })
    expect(db.select().from(content).all().map((row) => row.kind).sort()).toEqual(["agent", "map", "season", "season", "tier", "weapon"])
    expect(db.select().from(content).all().every((row) => row.gameVersion === "v1")).toBe(true)
    expect(getActLabel(db, "act-1")).toBe("V26 · ACT VI")
  })

  it("refreshes only when the newest Match has a new game_version", async () => {
    const db = newDb()
    insertMatch(db, "m1", "v1", 1, "agent-1")
    const fetchImpl = fakeFetch(smallContent())
    await refreshContentIfStale(db, fetchImpl)
    const callsAfterFirst = fetchImpl.mock.calls.length
    expect((await refreshContentIfStale(db, fetchImpl)).refreshed).toBe(false)
    expect(fetchImpl.mock.calls.length).toBe(callsAfterFirst)

    insertMatch(db, "m2", "v2", 2, "agent-1")
    expect((await refreshContentIfStale(db, fakeFetch(smallContent("Jett Renamed")))).refreshed).toBe(true)
    expect(getContentName(db, "agent", "agent-1")).toBe("Jett Renamed")
    expect(db.select().from(content).all().every((row) => row.gameVersion === "v2")).toBe(true)
  })

  it("keeps the previous cache when the fetch fails", async () => {
    const db = newDb()
    insertMatch(db, "m1", "v1", 1, "agent-1")
    await refreshContentIfStale(db, fakeFetch(smallContent()))
    insertMatch(db, "m2", "v2", 2, "agent-1")
    const result = await refreshContentIfStale(db, fakeFetch({}, { failing: true }))
    expect(result).toMatchObject({ refreshed: false, error: expect.stringContaining("503") })
    expect(getContentName(db, "agent", "agent-1")).toBe("Jett")
    expect(db.select().from(content).all().every((row) => row.gameVersion === "v1")).toBe(true)
  })

  it("keeps the previous cache when one endpoint changes shape", async () => {
    const db = newDb()
    await refreshContentIfStale(db, fakeFetch(smallContent()))
    insertMatch(db, "m2", "v2", 2, "agent-1")
    const result = await refreshContentIfStale(db, fakeFetch({ ...smallContent(), "/v1/maps": { data: "oops" } }))
    expect(result.refreshed).toBe(false)
    expect(getContentName(db, "map", "map-1")).toBe("Ascent")
  })
})

describe("fallbacks", () => {
  it("uses the name in Match JSON when the content row is missing", () => {
    const db = newDb()
    const rawMatch = {
      metadata: { match_id: "m1", season: { id: "act-9", short: "e9a9" }, map: { id: "map-9", name: "Lotus" } },
      players: [{ agent: { id: "agent-9", name: "Waylay" }, tier: { id: 5, name: "Iron 3" } }],
      kills: [{ weapon: { id: "weapon-9", name: "Ghost", type: "Weapon" } }],
    }
    storeRawMatch(db, "m1", rawMatch)
    expect(getContentName(db, "agent", "agent-9")).toBe("Waylay")
    expect(getContentName(db, "map", "map-9")).toBe("Lotus")
    expect(getContentName(db, "weapon", "weapon-9")).toBe("Ghost")
    expect(getContentName(db, "tier", "5")).toBe("Iron 3")
    expect(getActLabel(db, "act-9")).toBe("e9a9")
    expect(getContentName(db, "agent", "unknown")).toBeNull()
  })
})

describe("getMainAgentIds", () => {
  it("picks the most played agent within the selected Act, or across all Acts", () => {
    const db = newDb()
    insertMatch(db, "old1", "v1", 1, "agent-old", "act-old")
    insertMatch(db, "old2", "v1", 2, "agent-old", "act-old")
    insertMatch(db, "new1", "v1", 10, "agent-a")
    insertMatch(db, "new2", "v1", 11, "agent-b")
    insertMatch(db, "new3", "v1", 12, "agent-b")
    expect(getMainAgentIds(db, "act-1").get("puuid-1")).toBe("agent-b")
    expect(getMainAgentIds(db, "act-old").get("puuid-1")).toBe("agent-old")
    expect(getMainAgentIds(db, "all").get("puuid-1")).toBe("agent-b")
  })

  it("is empty with no Matches", () => {
    expect(getMainAgentIds(newDb()).size).toBe(0)
  })
})

describe.skipIf(!hasFixtures)("recorded fixtures", () => {
  const readJson = (filePath: string) => JSON.parse(readFileSync(filePath, "utf8"))
  const recordedContent = () =>
    fakeFetch(Object.fromEntries(Object.entries(endpointFiles).map(([endpointPath, fileName]) => [endpointPath, readJson(path.join(contentFixtureDir, fileName))])))

  it("resolves the fixture season id to V26 · ACT VI and gives every fixture agent an icon", async () => {
    const db = newDb()
    const fixtureMatches: FixtureMatch[] = readJson(matchesFixturePath).data
    for (const fixtureMatch of fixtureMatches) {
      storeRawMatch(db, fixtureMatch.metadata.match_id, fixtureMatch)
      normalizeMatch(db, fixtureMatch.metadata.match_id)
    }
    expect((await refreshContentIfStale(db, recordedContent())).refreshed).toBe(true)

    expect(getActLabel(db, fixtureMatches[0].metadata.season.id)).toBe("V26 · ACT VI")
    // Ability Draft uses a non-playable agent id (valorant-api's isPlayableCharacter=true list omits it): it has
    // no row and falls back to the Match JSON name, so the icon check covers the other Modes.
    const fixtureAgents = new Map(
      fixtureMatches.filter((fixtureMatch) => fixtureMatch.metadata.queue.id !== "abilitydraftarena")
        .flatMap((fixtureMatch) => fixtureMatch.players.map((player) => [player.agent.id, player.agent.name])),
    )
    const rows = db.select().from(content).all()
    for (const [agentId, agentName] of fixtureAgents) {
      const agentRow = rows.find((row) => row.kind === "agent" && row.id === agentId)
      expect(agentRow?.iconUrl, `icon for ${agentName}`).toBeTruthy()
    }
    expect(getContentName(db, "agent", "773f0c78-4486-752b-68ef-4585d7f4b848")).toBe("Unknown")
    expect(getMainAgentIds(db).size).toBeGreaterThan(0)
  })
})
