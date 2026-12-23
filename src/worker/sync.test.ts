import { getActiveTrackedPuuids } from "@/db/tracked-players"
import { readFileSync } from "node:fs"
import path from "node:path"
import { eq } from "drizzle-orm"
import { describe, expect, it, vi } from "vitest"
import { trackedPlayersConfigSchema } from "@/config/tracked-players"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { getTrackedPlayerCards } from "@/db/stats"
import { matches, mmrHistory, players, rawMatches, squadPlayers, squads, syncJobs } from "@/db/schema"
import type { HenrikClient } from "@/lib/henrikdev/client"
import { accountSchema, matchesSchema } from "@/lib/henrikdev/schemas"
import { buildMatch } from "./normalize/test-match"
import { enqueueBackfillIfNeeded, enqueueSyncIfIdle, processNextJob, registerConfigPlayers, startWorkerLoop } from "./sync"

const fixturePath = path.resolve(__dirname, "../../tests/fixtures/henrikdev/matches-v4.json")
const fixtureMatches = matchesSchema.parse(JSON.parse(readFileSync(fixturePath, "utf8"))).data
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

const account = (puuid: string) => ({ puuid, region: "ap", name: "Player1", tag: "1001" })

function mmrEntry(matchId: string) {
  return {
    match_id: matchId, rr: 50, last_change: 20, rr_before_update: 30, elo: 1050,
    tier: { id: 12, name: "Gold 1" }, tier_before_update: { id: 12, name: "Gold 1" },
    season: { id: "s1", short: "e1a1" }, date: "2026-01-01T00:00:00Z", map: { id: "m", name: "Ascent" },
    queue_id: "competitive", is_placement_match: false, afk_penalty: 0, rr_penalty: 0, refunded_rr: 0,
  }
}

async function registeredWithBackfill(henrik: Partial<HenrikClient>) {
  const context = setup({ getAccount: vi.fn().mockResolvedValue(account("puuid-1")), ...henrik })
  await registerConfigPlayers(context.db, context.henrik, config)
  return context
}

// Sync tests ignore the Backfill job that registration queues.
async function registered(henrik: Partial<HenrikClient>) {
  const context = await registeredWithBackfill(henrik)
  context.db.delete(syncJobs).run()
  return context
}

describe("Sync jobs", () => {
  it("MMR rows accumulate beyond the newest 20 and re-running adds no duplicates", async () => {
    const histories = [
      Array.from({ length: 20 }, (_, index) => mmrEntry(`m${index}`)),
      Array.from({ length: 20 }, (_, index) => mmrEntry(`m${index + 10}`)), // 10 overlap, 10 new
    ]
    const getMmrHistory = vi.fn().mockImplementation(async () => ({ history: histories.shift() ?? [] }))
    const { db, henrik } = await registered({ getMatches: vi.fn().mockResolvedValue([]), getMmrHistory })

    expect(enqueueSyncIfIdle(db)).toBe(true)
    await processNextJob(db, henrik)
    expect(db.select().from(mmrHistory).all()).toHaveLength(20)
    enqueueSyncIfIdle(db)
    await processNextJob(db, henrik)
    expect(db.select().from(mmrHistory).all()).toHaveLength(30)
    expect(db.select().from(syncJobs).all().map((job) => job.status)).toEqual(["done", "done"])
  })

  it("a short surrender is flagged Remake at normalize time, then un-flagged once Sync inserts its RR change", async () => {
    const shortSurrender = buildMatch("short", { realRounds: 2, paddedRounds: 10 })
    const getMmrHistory = vi.fn().mockResolvedValue({ history: [mmrEntry("short")] }) // last_change 20
    const { db, henrik } = await registered({ getMatches: vi.fn().mockResolvedValue([shortSurrender]), getMmrHistory })
    const savedRemakeFlag = () => db.select().from(matches).get()?.isRemake

    getMmrHistory.mockImplementationOnce(async () => {
      expect(savedRemakeFlag()).toBe(true) // Match already normalized, no RR row yet
      return { history: [mmrEntry("short")] }
    })
    enqueueSyncIfIdle(db)
    await processNextJob(db, henrik)
    expect(savedRemakeFlag()).toBe(false)
  })

  it("queues only one open sync, and a failed job is followed by a new pending row", async () => {
    const { db, henrik } = await registered({ getMatches: vi.fn().mockRejectedValue(new Error("upstream down")) })
    expect(enqueueSyncIfIdle(db)).toBe(true)
    expect(enqueueSyncIfIdle(db)).toBe(false)
    await processNextJob(db, henrik)
    expect(db.select().from(syncJobs).get()).toMatchObject({ status: "failed", error: "upstream down" })
    expect(enqueueSyncIfIdle(db)).toBe(true)
    expect(db.select().from(syncJobs).where(eq(syncJobs.status, "pending")).all()).toHaveLength(1)
  })

  it("a Match whose normalize throws leaves no raw row, so the next Sync retries it", async () => {
    const malformedMatch = { metadata: { match_id: "bad" } } // fails matchSchema in normalizeMatch
    const { db, henrik } = await registered({ getMatches: vi.fn().mockResolvedValue([malformedMatch]), getMmrHistory: vi.fn().mockResolvedValue({ history: [] }) })
    for (let attempt = 0; attempt < 2; attempt++) {
      enqueueSyncIfIdle(db)
      await processNextJob(db, henrik)
      expect(db.select().from(rawMatches).all()).toHaveLength(0)
    }
    // Failing twice (not "done" with 0 saved) proves the second Sync did not skip the Match as known.
    expect(db.select().from(syncJobs).all().map((job) => job.status)).toEqual(["failed", "failed"])
  })

  it("processNextJob returns false when nothing is pending", async () => {
    const { db, henrik } = await registered({})
    expect(await processNextJob(db, henrik)).toBe(false)
  })

  it("the worker loop queues a Sync at start and picks up a hand-inserted job within 2 s", async () => {
    vi.useFakeTimers()
    try {
      const { db, henrik } = await registered({ getMatches: vi.fn().mockResolvedValue([]), getMmrHistory: vi.fn().mockResolvedValue({ history: [] }) })
      const stop = startWorkerLoop(db, henrik)
      expect(db.select().from(syncJobs).all()).toHaveLength(1)
      await vi.advanceTimersByTimeAsync(2_000)
      expect(db.select().from(syncJobs).get()).toMatchObject({ status: "done" })

      db.insert(syncJobs).values({ kind: "sync", status: "pending", createdAt: Date.now() }).run()
      await vi.advanceTimersByTimeAsync(2_000)
      expect(db.select().from(syncJobs).all().map((job) => job.status)).toEqual(["done", "done"])
      stop()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe("Player cards (#247)", () => {
  const firstCard = "514ea59a-448c-ba70-9ebb-5faff372b6e2"
  const secondCard = "1711d20d-4b1c-c64a-14be-d4ae58a457c6"
  const DAY_MS = 24 * 60 * 60_000
  const cardOf = (db: ReturnType<typeof setup>["db"]) => db.select({ cardId: players.cardId, cardCheckedAt: players.cardCheckedAt }).from(players).get()
  async function setupCards() {
    const getAccount = vi.fn().mockResolvedValue({ ...account("puuid-1"), card: { id: firstCard } })
    const { db, henrik } = setup({ getAccount, getMatches: vi.fn().mockResolvedValue([]), getMmrHistory: vi.fn().mockResolvedValue({ history: [] }) })
    await registerConfigPlayers(db, henrik, config, () => 0)
    db.delete(syncJobs).run()
    const syncAt = async (time: number) => {
      enqueueSyncIfIdle(db, () => time)
      await processNextJob(db, henrik, () => time)
      return db.select().from(syncJobs).all().at(-1)!.status
    }
    return { db, getAccount, syncAt }
  }

  it("is stored when the player is added, with no extra request, and refreshed at most once a day", async () => {
    const { db, getAccount, syncAt } = await setupCards()
    expect(cardOf(db)).toEqual({ cardId: firstCard, cardCheckedAt: 0 })
    getAccount.mockResolvedValue({ ...account("puuid-1"), card: { id: secondCard } })
    await syncAt(DAY_MS - 1)
    expect(getAccount).toHaveBeenCalledTimes(1)
    await syncAt(DAY_MS)
    await syncAt(DAY_MS + 1)
    expect(getAccount).toHaveBeenCalledTimes(2)
    expect(cardOf(db)).toEqual({ cardId: secondCard, cardCheckedAt: DAY_MS })
  })

  it("fills in a player stored before cards existed on their first Sync", async () => {
    const { db, syncAt } = await setupCards()
    db.update(players).set({ cardId: null, cardCheckedAt: null }).run()
    await syncAt(5)
    expect(cardOf(db)).toEqual({ cardId: firstCard, cardCheckedAt: 5 })
  })

  it.each([
    ["the lookup fails", () => Promise.reject(new Error("api down"))],
    ["the account has no card", () => Promise.resolve(account("puuid-1"))],
    ["the Riot ID now belongs to someone else", () => Promise.resolve({ ...account("puuid-2"), card: { id: secondCard } })],
  ])("keeps the stored card and finishes the Sync when %s", async (_case, answer) => {
    vi.spyOn(console, "warn").mockImplementation(() => {})
    const { db, getAccount, syncAt } = await setupCards()
    getAccount.mockImplementation(answer)
    expect(await syncAt(DAY_MS)).toBe("done")
    expect(cardOf(db)).toEqual({ cardId: firstCard, cardCheckedAt: DAY_MS })
  })

  it("accepts the recorded card id, and an odd card never fails the account lookup", () => {
    const recorded = JSON.parse(readFileSync(path.resolve(__dirname, "../../tests/fixtures/henrikdev/account-v1.json"), "utf8"))
    expect(accountSchema.parse(recorded).data.card).toEqual({ id: firstCard })
    for (const card of [undefined, null, "x", { id: "../../evil" }]) expect(accountSchema.parse({ ...recorded, data: { ...recorded.data, card } }).data.card).toBeUndefined()
  })
})

describe("Sync with recorded Matches", () => {
  it("saves raw + derived rows; a second run inserts no duplicates; card shows hand-computed ACS and K/D", async () => {
    const getMatches = vi.fn().mockResolvedValue([fixtureMatch])
    const { db, henrik } = await registered({
      getAccount: vi.fn().mockResolvedValue(account(trackedPlayer.puuid)),
      getMatches,
      getMmrHistory: vi.fn().mockResolvedValue({ history: [] }),
    })
    enqueueSyncIfIdle(db)
    await processNextJob(db, henrik)
    // 1 Match < page size: one page only.
    expect(getMatches).toHaveBeenCalledTimes(1)
    expect(getMatches).toHaveBeenCalledWith("ap", trackedPlayer.puuid, { size: 10, start: 0 })
    expect(db.select().from(syncJobs).get()).toMatchObject({ status: "done", progress: { page: 0, matchesSaved: 1 } })
    expect(db.select().from(rawMatches).all()).toHaveLength(1)
    expect(db.select().from(players).get()).toMatchObject({ riotId: "Player1#1001", isAdmin: true })

    enqueueSyncIfIdle(db)
    await processNextJob(db, henrik)
    expect(db.select().from(rawMatches).all()).toHaveLength(1)
    expect(db.select().from(syncJobs).all()[1]).toMatchObject({ status: "done", progress: { matchesSaved: 0 } })

    // Hand-computed from the raw JSON: score 2691 / 18 rounds = 149.5; kills 8 / deaths 14.
    expect(trackedPlayer.stats).toMatchObject({ score: 2691, kills: 8, deaths: 14 })
    const [card] = getTrackedPlayerCards(db, getActiveTrackedPuuids(db))
    expect(card).toMatchObject({ riotId: "Player1#1001", acs: 149.5, kd: 8 / 14, matchCount: 1 })
    expect(getTrackedPlayerCards(db, getActiveTrackedPuuids(db), "unrated")[0]).toMatchObject({ acs: null, kd: null, matchCount: 0 })
  })

  it("keeps paging while a full page has unknown Matches and stops at a page of known ones", async () => {
    const getMatches = vi.fn().mockResolvedValue(Array.from({ length: 10 }, () => fixtureMatch))
    const { db, henrik } = await registered({
      getAccount: vi.fn().mockResolvedValue(account(trackedPlayer.puuid)),
      getMatches,
      getMmrHistory: vi.fn().mockResolvedValue({ history: [] }),
    })
    // Page 0 is full and unknown; page 1 returns the same id, now known -> exactly 2 pages.
    enqueueSyncIfIdle(db)
    await processNextJob(db, henrik)
    expect(getMatches).toHaveBeenCalledTimes(2)
  })

  it("caps paging at 3 pages per player even when every page is full and unknown", async () => {
    let nextId = 0
    const getMatches = vi.fn().mockImplementation(async () => Array.from({ length: 10 }, () => (
      { ...fixtureMatch, metadata: { ...fixtureMatch.metadata, match_id: `cap-${nextId++}` } }
    )))
    const { db, henrik } = await registered({
      getAccount: vi.fn().mockResolvedValue(account(trackedPlayer.puuid)),
      getMatches,
      getMmrHistory: vi.fn().mockResolvedValue({ history: [] }),
    })
    enqueueSyncIfIdle(db)
    await processNextJob(db, henrik)
    expect(getMatches).toHaveBeenCalledTimes(3)
  })
})

describe("Backfill jobs", () => {
  const fakeMatch = (matchId: string) => ({ metadata: { match_id: matchId } })

  it("queues exactly one backfill per new player, even when registered again", async () => {
    const { db, henrik } = await registeredWithBackfill({})
    await registerConfigPlayers(db, henrik, config)
    expect(db.select().from(syncJobs).all()).toMatchObject([{ kind: "backfill", puuid: "puuid-1", status: "pending" }])
  })

  it("pages until an empty page, saves the cursor and sets the done time", async () => {
    const getMatches = vi.fn().mockResolvedValue([])
    const { db, henrik } = await registeredWithBackfill({ getMatches })
    await processNextJob(db, henrik, () => 5)
    expect(getMatches).toHaveBeenCalledWith("ap", "puuid-1", { size: 10, start: 0 })
    expect(db.select().from(syncJobs).get()).toMatchObject({ status: "done", progress: { page: 0, matchesSaved: 0 }, finishedAt: 5 })
    expect(db.select().from(players).get()).toMatchObject({ backfillDoneAt: 5 })
    expect(enqueueBackfillIfNeeded(db, "puuid-1")).toBe(false)
  })

  it("a failed backfill resumes at the saved cursor via a new job", async () => {
    const getMatches = vi.fn().mockRejectedValue(new Error("upstream down"))
    const { db, henrik } = await registeredWithBackfill({ getMatches })
    db.update(players).set({ backfillCursor: 30 }).run()
    await processNextJob(db, henrik)
    expect(db.select().from(syncJobs).get()).toMatchObject({ status: "failed", error: "upstream down" })
    expect(getMatches).toHaveBeenLastCalledWith("ap", "puuid-1", { size: 10, start: 30 })
    expect(enqueueBackfillIfNeeded(db, "puuid-1")).toBe(true)
  })

  it("the worker loop resets a running backfill to pending and finishes it", async () => {
    vi.useFakeTimers()
    try {
      const { db, henrik } = await registeredWithBackfill({ getMatches: vi.fn().mockResolvedValue([]), getMmrHistory: vi.fn().mockResolvedValue({ history: [] }) })
      db.update(syncJobs).set({ status: "running" }).run()
      const stop = startWorkerLoop(db, henrik)
      await vi.advanceTimersByTimeAsync(2_000)
      expect(db.select().from(syncJobs).all().map((job) => [job.kind, job.status])).toEqual([["backfill", "done"], ["sync", "done"]])
      stop()
    } finally {
      vi.useRealTimers()
    }
  })

  it("claims a pending Sync before an older pending Backfill", async () => {
    const { db, henrik } = await registeredWithBackfill({ getMatches: vi.fn().mockResolvedValue([]), getMmrHistory: vi.fn().mockResolvedValue({ history: [] }) })
    enqueueSyncIfIdle(db)
    await processNextJob(db, henrik)
    expect(db.select().from(syncJobs).all().map((job) => [job.kind, job.status])).toEqual([["backfill", "pending"], ["sync", "done"]])
  })

  it("advances one page per claim, resumes at the cursor and keeps exactly one open backfill", async () => {
    const pages = [[fakeMatch("k1")], [fakeMatch("k2")], []]
    const getMatches = vi.fn().mockImplementation(async () => pages.shift() ?? [])
    const { db, henrik } = await registeredWithBackfill({ getMatches })
    // Already-known Matches, so the pages need no recorded fixture.
    for (const matchId of ["k1", "k2"]) db.insert(rawMatches).values({ matchId, apiVersion: "v4", fetchedAt: 1, jsonGzip: Buffer.from("x") }).run()
    const backfillJobs = () => db.select().from(syncJobs).all().filter((job) => job.kind === "backfill")
    db.update(players).set({ backfillCursor: 20 }).run()

    await processNextJob(db, henrik)
    expect(getMatches).toHaveBeenLastCalledWith("ap", "puuid-1", { size: 10, start: 20 })
    expect(backfillJobs()).toMatchObject([{ status: "pending", progress: { page: 2, matchesSaved: 0 } }])
    expect(db.select().from(players).get()).toMatchObject({ backfillCursor: 30, backfillDoneAt: null })
    expect(enqueueBackfillIfNeeded(db, "puuid-1")).toBe(false)

    await processNextJob(db, henrik)
    expect(getMatches).toHaveBeenLastCalledWith("ap", "puuid-1", { size: 10, start: 30 })
    expect(backfillJobs()).toHaveLength(1)

    await processNextJob(db, henrik)
    expect(getMatches).toHaveBeenLastCalledWith("ap", "puuid-1", { size: 10, start: 40 })
    expect(backfillJobs()).toMatchObject([{ status: "done" }])
    expect(db.select().from(players).get()!.backfillDoneAt).not.toBeNull()
    expect(await processNextJob(db, henrik)).toBe(false)
  })

  it("a failed backfill gets a new job from the timer path", async () => {
    vi.useFakeTimers()
    try {
      const { db, henrik } = await registeredWithBackfill({ getMatches: vi.fn().mockRejectedValue(new Error("down")) })
      await processNextJob(db, henrik)
      const stop = startWorkerLoop(db, henrik, { pollMs: 1e9 })
      await vi.advanceTimersByTimeAsync(30 * 60_000)
      expect(db.select().from(syncJobs).all().filter((job) => job.kind === "backfill").map((job) => job.status)).toEqual(["failed", "pending"])
      stop()
    } finally {
      vi.useRealTimers()
    }
  })

  it("a malformed Match fails the backfill and leaves no raw row", async () => {
    const { db, henrik } = await registeredWithBackfill({ getMatches: vi.fn().mockResolvedValue([fakeMatch("bad")]) })
    await processNextJob(db, henrik)
    expect(db.select().from(rawMatches).all()).toHaveLength(0)
    expect(db.select().from(syncJobs).get()).toMatchObject({ status: "failed" })
  })
})

describe("Backfill with recorded Matches", () => {
  it("saves each page, advances the cursor, records progress and stops at an empty page", async () => {
    const pages = [
      Array.from({ length: 10 }, (_, index) => ({ ...fixtureMatch, metadata: { ...fixtureMatch.metadata, match_id: `bf-${index}` } })),
      Array.from({ length: 3 }, (_, index) => ({ ...fixtureMatch, metadata: { ...fixtureMatch.metadata, match_id: `bf-x${index}` } })),
      [],
    ]
    const getMatches = vi.fn().mockImplementation(async () => pages.shift() ?? [])
    const { db, henrik } = await registeredWithBackfill({ getAccount: vi.fn().mockResolvedValue(account(trackedPlayer.puuid)), getMatches })
    while (await processNextJob(db, henrik));
    expect(getMatches.mock.calls.map((call) => call[2].start)).toEqual([0, 10, 20])
    expect(db.select().from(players).get()).toMatchObject({ backfillCursor: 20 })
    expect(db.select().from(syncJobs).get()).toMatchObject({ status: "done", progress: { page: 2, matchesSaved: 13 } })
    expect(db.select().from(players).get()!.backfillDoneAt).not.toBeNull()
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
})

describe("Squad Sync jobs", () => {
  async function twoPlayersOneSquad() {
    const getMatches = vi.fn().mockResolvedValue([])
    const { db, henrik } = setup({ getMatches, getMmrHistory: vi.fn().mockResolvedValue({ history: [] }) })
    db.insert(players).values([{ puuid: "in-squad", riotId: "A#1", region: "eu" }, { puuid: "other", riotId: "B#1", region: "eu" }, { puuid: "removed-here", riotId: "C#1", region: "eu" }]).run()
    db.insert(squads).values({ id: 1, name: "Squad", slug: "squad", createdAt: 0 }).run()
    db.insert(squadPlayers).values([{ squadId: 1, puuid: "in-squad", addedAt: 0 }, { squadId: 1, puuid: "removed-here", status: "removed", addedAt: 0 }]).run()
    return { db, henrik, getMatches }
  }
  const syncedPuuids = (getMatches: ReturnType<typeof vi.fn>) => getMatches.mock.calls.map((call) => call[1])

  it("syncs only the Squad's active players", async () => {
    const { db, henrik, getMatches } = await twoPlayersOneSquad()
    expect(enqueueSyncIfIdle(db, Date.now, 1)).toBe(true)
    await processNextJob(db, henrik)
    expect(syncedPuuids(getMatches)).toEqual(["in-squad"])
    expect(db.select().from(syncJobs).get()).toMatchObject({ squadId: 1, status: "done" })
  })

  it("a global Sync still syncs every active player", async () => {
    const { db, henrik, getMatches } = await twoPlayersOneSquad()
    enqueueSyncIfIdle(db)
    await processNextJob(db, henrik)
    expect(syncedPuuids(getMatches).sort()).toEqual(["in-squad", "other", "removed-here"])
  })

  it("de-duplicates open Syncs per Squad, independently of the global one", () => {
    const { db } = setup({})
    expect(enqueueSyncIfIdle(db, Date.now, 1)).toBe(true)
    expect(enqueueSyncIfIdle(db, Date.now, 1)).toBe(false)
    expect(enqueueSyncIfIdle(db, Date.now, 2)).toBe(true)
    expect(enqueueSyncIfIdle(db)).toBe(true)
    expect(enqueueSyncIfIdle(db)).toBe(false)
  })
})
