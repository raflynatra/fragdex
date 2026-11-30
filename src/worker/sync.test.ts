import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import { loadTrackedPlayersConfig, trackedPlayersConfigSchema } from "@/config/tracked-players"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { getTrackedPlayerCards } from "@/db/stats"
import { players, rawMatches, syncJobs } from "@/db/schema"
import type { HenrikClient } from "@/lib/henrikdev/client"
import { matchesSchema } from "@/lib/henrikdev/schemas"
import { runTracerSync } from "./sync"

const fixturePath = path.resolve(__dirname, "../../tests/fixtures/henrikdev/matches-v4.json")
// tests/ is gitignored, so the recorded fixture is absent in CI; the runTracerSync tests skip then.
const hasFixture = existsSync(fixturePath)
const fixtureMatches = hasFixture ? matchesSchema.parse(JSON.parse(readFileSync(fixturePath, "utf8"))).data : []
// A normal 2-Team, 18-round Match from the fixture; the tracked player is its first player.
const fixtureMatch = fixtureMatches.find((match) => match.teams.length === 2 && match.rounds.length === 18)!
const trackedPlayer = fixtureMatch?.players[0]
const config = trackedPlayersConfigSchema.parse({
  admin: "Player1#1001",
  players: [{ riotId: "Player1#1001", region: "ap" }],
})

function setup(henrik: Partial<HenrikClient>) {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  return { db, henrik: henrik as HenrikClient }
}

describe.skipIf(!hasFixture)("runTracerSync", () => {
  it("saves raw + derived rows and marks the job done; card shows hand-computed ACS and K/D", async () => {
    const getMatches = vi.fn().mockResolvedValue([fixtureMatch])
    const { db, henrik } = setup({
      getAccount: vi.fn().mockResolvedValue({ puuid: trackedPlayer.puuid, region: "ap", name: "Player1", tag: "1001" }),
      getMatches,
    })
    const jobId = await runTracerSync(db, henrik, config)

    expect(getMatches).toHaveBeenCalledWith("ap", trackedPlayer.puuid, { size: 10, start: 0 })
    expect(db.select().from(syncJobs).get()).toMatchObject({ id: jobId, status: "done", progress: { page: 0, matchesSaved: 1 } })
    expect(db.select().from(rawMatches).all()).toHaveLength(1)
    expect(db.select().from(players).get()).toMatchObject({ riotId: "Player1#1001", isAdmin: true })

    // Hand-computed from the raw JSON: score 2691 / 18 rounds = 149.5; kills 8 / deaths 14.
    expect(trackedPlayer.stats).toMatchObject({ score: 2691, kills: 8, deaths: 14 })
    const [card] = getTrackedPlayerCards(db)
    expect(card).toMatchObject({ riotId: "Player1#1001", acs: 149.5, kd: 8 / 14, matchCount: 1 })
  })

  it("marks the job failed when the fetch throws", async () => {
    const { db, henrik } = setup({
      getAccount: vi.fn().mockResolvedValue({ puuid: "x", region: "ap", name: "Player1", tag: "1001" }),
      getMatches: vi.fn().mockRejectedValue(new Error("upstream down")),
    })
    await runTracerSync(db, henrik, config)
    expect(db.select().from(syncJobs).get()).toMatchObject({ status: "failed", error: "upstream down" })
  })

  it("excludes other Modes from the card", async () => {
    const { db, henrik } = setup({
      getAccount: vi.fn().mockResolvedValue({ puuid: trackedPlayer.puuid, region: "ap", name: "Player1", tag: "1001" }),
      getMatches: vi.fn().mockResolvedValue([fixtureMatch]),
    })
    await runTracerSync(db, henrik, config)
    expect(getTrackedPlayerCards(db, "unrated")[0]).toMatchObject({ acs: null, kd: null, matchCount: 0 })
  })
})

describe("config", () => {
  it("rejects bad Riot IDs, regions and admin not in list", () => {
    const valid = { admin: "a#1", players: [{ riotId: "a#1", region: "ap" }] }
    expect(trackedPlayersConfigSchema.safeParse(valid).success).toBe(true)
    expect(trackedPlayersConfigSchema.safeParse({ ...valid, players: [{ riotId: "a1", region: "ap" }] }).success).toBe(false)
    expect(trackedPlayersConfigSchema.safeParse({ ...valid, players: [{ riotId: "a#1", region: "xx" }] }).success).toBe(false)
    expect(trackedPlayersConfigSchema.safeParse({ ...valid, admin: "b#2" }).success).toBe(false)
  })

  it("throws on a missing file", () => {
    expect(() => loadTrackedPlayersConfig("does-not-exist.json")).toThrow(/does-not-exist\.json.*tracked-players\.example\.json/)
  })
})
