import { readFileSync } from "node:fs"
import path from "node:path"
import { eq } from "drizzle-orm"
import { afterEach, describe, expect, it, vi } from "vitest"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { players, squadApiKeys, squadPlayers, squads, syncJobs } from "@/db/schema"
import { saveSquadApiKey } from "@/db/squad-api-keys"
import { createKeyPool } from "./key-pool"
import { enqueueVerifyForCheckingKeys } from "./verify-key"
import { enqueueBackfillIfNeeded, enqueueSyncIfIdle, processNextJob, startWorkerLoop, SYNC_INTERVAL_MS } from "./sync"

const fixtureFile = (fileName: string) => JSON.parse(readFileSync(path.resolve(__dirname, "../../tests/fixtures/henrikdev", fileName), "utf8"))
const accountFixture = fixtureFile("account-v1.json")
const mmrFixture = fixtureFile("mmr-history-v2.json")
const SECRET = "test-secret"

/** Fake HenrikDev: answers per API Key (the Authorization header), records every request as [key, path]. */
function fakeHenrik(rejectedKeys: string[] = [], status = 200) {
  const requests: [string, string][] = []
  const fetchImpl = (async (url: string, init: { headers: { Authorization: string } }) => {
    const key = init.headers.Authorization
    const requestPath = new URL(url).pathname
    requests.push([key, requestPath])
    if (rejectedKeys.includes(key)) return new Response("{}", { status: 401 })
    if (status !== 200) return new Response("{}", { status })
    const body = requestPath.includes("/account/") ? accountFixture : requestPath.includes("mmr-history") ? { ...mmrFixture, data: { ...mmrFixture.data, history: [] } } : { status: 200, data: [] }
    return new Response(JSON.stringify(body), { status: 200 })
  }) as unknown as typeof fetch
  return { fetchImpl, requests, keysUsed: () => [...new Set(requests.map(([key]) => key))] }
}

/** Two Squads; player "shared" is tracked by both, "only2" by Squad 2 only. Keys are "key-<squad>" and already valid unless `statuses` says otherwise. */
function setup(fetchImpl: typeof fetch, statuses: Record<number, "checking" | "valid" | "invalid" | null> = { 1: "valid", 2: "valid" }) {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  db.insert(squads).values([{ id: 1, name: "One", slug: "one", createdAt: 0 }, { id: 2, name: "Two", slug: "two", createdAt: 0 }]).run()
  db.insert(players).values([{ puuid: "shared", riotId: "Shared#1", region: "eu" }, { puuid: "only2", riotId: "Only#2", region: "eu" }]).run()
  db.insert(squadPlayers).values([{ squadId: 1, puuid: "shared", addedAt: 1 }, { squadId: 2, puuid: "shared", addedAt: 1 }, { squadId: 2, puuid: "only2", addedAt: 2 }]).run()
  for (const [squadId, status] of Object.entries(statuses)) {
    if (!status) continue
    saveSquadApiKey(db, Number(squadId), `key-${squadId}`, SECRET, 0)
    db.update(squadApiKeys).set({ status }).where(eq(squadApiKeys.squadId, Number(squadId))).run()
  }
  db.delete(syncJobs).run()
  const pool = createKeyPool(db, { secret: SECRET, fetchImpl, sleep: async () => {} })
  return { db, pool }
}

const keyStatus = (db: ReturnType<typeof setup>["db"], squadId: number) => db.select().from(squadApiKeys).where(eq(squadApiKeys.squadId, squadId)).get()
const lastJob = (db: ReturnType<typeof setup>["db"]) => db.select().from(syncJobs).orderBy(syncJobs.id).all().at(-1)!

describe("per-key rate windows", () => {
  it("two keys do not share a window: key 1 waits after 30 requests while key 2 sends at once", async () => {
    let clock = 1_000_000
    const sleeps: number[] = []
    const { db } = setup(fakeHenrik().fetchImpl)
    const pool = createKeyPool(db, { secret: SECRET, fetchImpl: fakeHenrik().fetchImpl, now: () => clock, sleep: async (milliseconds) => { sleeps.push(milliseconds); clock += milliseconds } })
    const first = pool.forSquad(1)!.client
    const second = pool.forSquad(2)!.client
    for (let call = 0; call < 30; call++) await first.getAccount("n", "t")
    expect(sleeps).toEqual([])
    expect(first.requestsInWindow()).toBe(30)
    expect(second.requestsInWindow()).toBe(0)
    await second.getAccount("n", "t")
    expect(sleeps).toEqual([])
    await first.getAccount("n", "t") // the 31st on key 1 waits for its window
    expect(sleeps).toHaveLength(1)
  })
})

describe("key choice for a shared player", () => {
  it("picks the key with the fewest requests in the window, and ties go to the lowest squad id", async () => {
    const { pool } = setup(fakeHenrik().fetchImpl)
    expect(pool.forPlayer("shared")!.squadId).toBe(1) // tie
    await pool.forSquad(1)!.client.getAccount("n", "t")
    expect(pool.forPlayer("shared")!.squadId).toBe(2) // key 1 is busier
    await pool.forSquad(2)!.client.getAccount("n", "t")
    expect(pool.forPlayer("shared")!.squadId).toBe(1) // tie again
  })

  it("only considers valid keys of Squads tracking the player", () => {
    const { pool } = setup(fakeHenrik().fetchImpl, { 1: "invalid", 2: "valid" })
    expect(pool.forPlayer("shared")!.squadId).toBe(2)
    expect(setup(fakeHenrik().fetchImpl, { 1: "valid", 2: "valid" }).pool.forPlayer("only2")!.squadId).toBe(2)
    expect(setup(fakeHenrik().fetchImpl, { 1: "valid", 2: "checking" }).pool.forPlayer("only2")).toBeNull()
  })
})

describe("a rejected key", () => {
  it("is marked invalid while the shared player keeps syncing with the other key", async () => {
    const henrik = fakeHenrik(["key-1"])
    const { db, pool } = setup(henrik.fetchImpl)
    enqueueSyncIfIdle(db, () => 5)
    await processNextJob(db, pool)
    expect(keyStatus(db, 1)).toMatchObject({ status: "invalid", lastError: expect.stringContaining("rejected") })
    expect(keyStatus(db, 2)).toMatchObject({ status: "valid" })
    expect(lastJob(db)).toMatchObject({ kind: "sync", status: "done", keySquadId: 2 })
    // both players synced; every match/mmr request after the 401 used key 2
    const syncedPaths = henrik.requests.filter(([key]) => key === "key-2").map(([, requestPath]) => requestPath)
    expect(syncedPaths.some((requestPath) => requestPath.includes("/matches/eu/pc/shared"))).toBe(true)
    expect(syncedPaths.some((requestPath) => requestPath.includes("/matches/eu/pc/only2"))).toBe(true)
  })
})

describe("no valid key", () => {
  it("skips the player: the Sync ends done with no request, the Backfill ends without a done time", async () => {
    const henrik = fakeHenrik()
    const { db, pool } = setup(henrik.fetchImpl, { 1: "invalid", 2: null })
    enqueueSyncIfIdle(db)
    enqueueBackfillIfNeeded(db, "shared")
    while (await processNextJob(db, pool));
    expect(db.select().from(syncJobs).all().map((job) => [job.kind, job.status])).toEqual([["sync", "done"], ["backfill", "done"]])
    expect(henrik.requests).toEqual([])
    expect(db.select().from(players).where(eq(players.puuid, "shared")).get()?.backfillDoneAt).toBeNull()
  })
})

describe("verify_key", () => {
  const queueVerify = (db: ReturnType<typeof setup>["db"], squadId: number) => db.insert(syncJobs).values({ kind: "verify_key", squadId, status: "pending", createdAt: 1 }).run()

  it("marks the key valid after one lookup of a Tracked Player's account", async () => {
    const henrik = fakeHenrik()
    const { db, pool } = setup(henrik.fetchImpl, { 1: "checking", 2: "valid" })
    queueVerify(db, 1)
    await processNextJob(db, pool, () => 99)
    expect(keyStatus(db, 1)).toMatchObject({ status: "valid", lastError: null, checkedAt: 99 })
    expect(henrik.requests).toEqual([["key-1", "/valorant/v1/account/Shared/1"]])
    expect(lastJob(db)).toMatchObject({ status: "done", keySquadId: 1 })
  })

  it("marks a rejected key invalid with the reason", async () => {
    const { db, pool } = setup(fakeHenrik(["key-1"]).fetchImpl, { 1: "checking", 2: null })
    queueVerify(db, 1)
    await processNextJob(db, pool)
    expect(keyStatus(db, 1)).toMatchObject({ status: "invalid", lastError: "HenrikDev rejected the API Key (HTTP 401)" })
  })

  it("uses a fixed account for a Squad with no players, and an unknown account still proves the key", async () => {
    const requests: string[] = []
    const { db, pool } = setup((async (url: string) => { requests.push(new URL(url).pathname); return new Response("{}", { status: 404 }) }) as unknown as typeof fetch, { 1: "checking", 2: null })
    db.delete(squadPlayers).where(eq(squadPlayers.squadId, 1)).run()
    queueVerify(db, 1)
    await processNextJob(db, pool)
    expect(requests).toEqual(["/valorant/v1/account/Fragdex/0000"])
    expect(keyStatus(db, 1)?.status).toBe("valid")
  })

  it("leaves the key checking when HenrikDev is down, and the interval re-queues the check", async () => {
    const { db, pool } = setup(fakeHenrik([], 500).fetchImpl, { 1: "checking", 2: null })
    queueVerify(db, 1)
    await processNextJob(db, pool)
    expect(keyStatus(db, 1)).toMatchObject({ status: "checking", lastError: expect.stringContaining("500") })
    expect(lastJob(db)).toMatchObject({ status: "failed" })
    enqueueVerifyForCheckingKeys(db)
    enqueueVerifyForCheckingKeys(db) // one open check only
    expect(db.select().from(syncJobs).all().filter((job) => job.status === "pending")).toHaveLength(1)
  })

  it("does not touch a key that was replaced while the check ran", async () => {
    const { db, pool } = setup(async () => {
      saveSquadApiKey(db, 1, "key-new-9999", SECRET, 0) // the Owner replaces the key mid-check
      return new Response("{}", { status: 401 })
    }, { 1: "checking", 2: null })
    queueVerify(db, 1)
    await processNextJob(db, pool)
    expect(keyStatus(db, 1)).toMatchObject({ status: "checking", last4: "9999" })
  })
})

describe("add_player", () => {
  it("resolves the new player with the requesting Squad's key, not another valid one", async () => {
    const henrik = fakeHenrik()
    const { db, pool } = setup(henrik.fetchImpl)
    db.insert(syncJobs).values({ kind: "add_player", squadId: 2, payload: { riotId: "Player0#1000", region: "ap" }, status: "pending", createdAt: 1 }).run()
    await processNextJob(db, pool)
    expect(henrik.keysUsed()).toEqual(["key-2"])
    expect(db.select().from(syncJobs).get()).toMatchObject({ status: "done", keySquadId: 2 })
  })

  it("fails without a valid key for the Squad, making no request", async () => {
    const henrik = fakeHenrik()
    const { db, pool } = setup(henrik.fetchImpl, { 1: "valid", 2: "invalid" })
    db.insert(syncJobs).values({ kind: "add_player", squadId: 2, payload: { riotId: "Player0#1000", region: "ap" }, status: "pending", createdAt: 1 }).run()
    await processNextJob(db, pool)
    expect(db.select().from(syncJobs).get()).toMatchObject({ status: "failed", error: "this Squad has no valid API Key" })
    expect(henrik.requests).toEqual([])
  })
})

describe("schedule", () => {
  afterEach(() => vi.useRealTimers())

  it("queues a scheduled Sync every 15 minutes", async () => {
    vi.useFakeTimers()
    expect(SYNC_INTERVAL_MS).toBe(15 * 60_000)
    const { db, pool } = setup(fakeHenrik().fetchImpl)
    const stop = startWorkerLoop(db, pool, { pollMs: 1e9 })
    const queuedSyncs = () => db.select().from(syncJobs).all().filter((job) => job.kind === "sync").length
    expect(queuedSyncs()).toBe(1)
    db.update(syncJobs).set({ status: "done" }).run()
    await vi.advanceTimersByTimeAsync(15 * 60_000 - 1)
    expect(queuedSyncs()).toBe(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(queuedSyncs()).toBe(2)
    stop()
  })
})
