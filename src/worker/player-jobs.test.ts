import { and, eq } from "drizzle-orm"
import { afterEach, describe, expect, it, vi } from "vitest"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { playerAliases, players, squadMembers, squadPlayers, squads, syncJobs, users } from "@/db/schema"
import type { HenrikClient } from "@/lib/henrikdev/client"
import { getActiveTrackedPuuids } from "@/db/tracked-players"
import { enqueuePurgesDue, REMOVAL_GRACE_MS } from "./purge"
import { configStatus } from "./reconcile"
import { processNextJob, startWorkerLoop } from "./sync"

const puuidsByName: Record<string, string> = { ana: "puuid-ana", bob: "puuid-bob" }

function setup() {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  db.insert(squads).values([{ id: 1, name: "One", slug: "one", createdAt: 0 }, { id: 2, name: "Two", slug: "two", createdAt: 0 }]).run()
  const getAccount = vi.fn(async (name: string) => {
    if (!(name in puuidsByName)) throw new Error("account not found")
    return { puuid: puuidsByName[name], region: "ap", name, tag: "1" }
  })
  return { db, getAccount, henrik: { getAccount } as unknown as HenrikClient }
}

afterEach(() => {
  vi.unstubAllEnvs()
  configStatus.unresolvedRiotIds = []
})

type Context = ReturnType<typeof setup>
const queueAdd = (context: Context, riotId: string, now = 0, squadId = 1) =>
  context.db.insert(syncJobs).values({ kind: "add_player", squadId, payload: { riotId, region: "ap" }, status: "pending", createdAt: now }).run()
const queueRemove = (context: Context, puuid: string, now = 0, squadId = 1) =>
  context.db.insert(syncJobs).values({ kind: "remove_player", squadId, puuid, status: "pending", createdAt: now }).run()
const runAll = async (context: Context, now = () => 0) => {
  while (await processNextJob(context.db, context.henrik, now));
}
const jobStatuses = (context: Context, kind: "add_player" | "remove_player") =>
  context.db.select().from(syncJobs).where(eq(syncJobs.kind, kind)).all().map((job) => job.status)
const squadRow = (context: Context, squadId: number, puuid: string) =>
  context.db.select().from(squadPlayers).where(and(eq(squadPlayers.squadId, squadId), eq(squadPlayers.puuid, puuid))).get()
const player = (context: Context, puuid: string) => context.db.select().from(players).where(eq(players.puuid, puuid)).get()
const backfillJobs = (context: Context) => context.db.select().from(syncJobs).where(eq(syncJobs.kind, "backfill")).all()

describe("add_player", () => {
  it("resolves, registers into the job's Squad and queues a Backfill", async () => {
    const context = setup()
    queueAdd(context, "ana#1")
    queueAdd(context, "bob#1", 1)
    await runAll(context)
    expect(context.db.select().from(players).all().map((row) => row.puuid)).toEqual(["puuid-ana", "puuid-bob"])
    expect(context.db.select().from(squadPlayers).all().map((row) => [row.squadId, row.puuid, row.status])).toEqual([[1, "puuid-ana", "active"], [1, "puuid-bob", "active"]])
    expect(backfillJobs(context)).toHaveLength(2)
    expect(jobStatuses(context, "add_player")).toEqual(["done", "done"])
  })

  it("an unresolvable Riot ID changes nothing, fails the job and surfaces the warning; a later success clears it", async () => {
    const context = setup()
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    queueAdd(context, "ghost#1")
    await runAll(context)
    expect(context.db.select().from(players).all()).toHaveLength(0)
    expect(context.db.select().from(squadPlayers).all()).toHaveLength(0)
    expect(context.db.select().from(playerAliases).all()).toHaveLength(0)
    expect(context.db.select().from(syncJobs).where(eq(syncJobs.kind, "add_player")).get()).toMatchObject({ status: "failed", error: "could not find ghost#1" })
    expect(configStatus.unresolvedRiotIds).toEqual(["ghost#1"])
    puuidsByName.ghost = "puuid-ghost"
    queueAdd(context, "ghost#1", 5)
    await runAll(context)
    delete puuidsByName.ghost
    expect(configStatus.unresolvedRiotIds).toEqual([])
    warn.mockRestore()
  })

  it("adding an active player again is a no-op: no lookup, no second row", async () => {
    const context = setup()
    queueAdd(context, "ana#1")
    await runAll(context)
    context.getAccount.mockClear()
    queueAdd(context, "ANA#1", 1)
    await runAll(context)
    expect(context.getAccount).not.toHaveBeenCalled()
    expect(context.db.select().from(squadPlayers).all()).toHaveLength(1)
  })

  it("a player another Squad already tracks is reused: no lookup and no new Backfill", async () => {
    const context = setup()
    queueAdd(context, "ana#1")
    await runAll(context)
    context.db.update(players).set({ backfillDoneAt: 50 }).run() // the first Squad's Backfill finished
    context.db.delete(syncJobs).where(eq(syncJobs.kind, "backfill")).run()
    context.getAccount.mockClear()
    queueAdd(context, "ana#1", 1, 2)
    await runAll(context)
    expect(context.getAccount).not.toHaveBeenCalled()
    expect(backfillJobs(context)).toHaveLength(0)
    expect(context.db.select().from(players).all()).toHaveLength(1)
    expect(context.db.select().from(squadPlayers).all().map((row) => [row.squadId, row.status])).toEqual([[1, "active"], [2, "active"]])
  })

  it("a failure while joining the Squad rolls back the player writes", async () => {
    const context = setup()
    context.db.delete(squads).where(eq(squads.id, 1)).run() // the squad_players insert violates its foreign key
    queueAdd(context, "ana#1")
    await runAll(context)
    expect(jobStatuses(context, "add_player")).toEqual(["failed"])
    expect(context.db.select().from(players).all()).toHaveLength(0)
    expect(backfillJobs(context)).toHaveLength(0)
  })

  it("fails without a Squad", async () => {
    const context = setup()
    context.db.insert(syncJobs).values({ kind: "add_player", payload: { riotId: "ana#1", region: "ap" }, status: "pending", createdAt: 0 }).run()
    await runAll(context)
    expect(context.db.select().from(syncJobs).get()).toMatchObject({ status: "failed", error: "add_player job has no Squad" })
    expect(context.getAccount).not.toHaveBeenCalled()
  })
})

describe("remove_player and undo (F03)", () => {
  async function pair() {
    const context = setup()
    queueAdd(context, "ana#1")
    queueAdd(context, "bob#1", 1)
    await runAll(context)
    return context
  }

  it("hides the player at once; the data stays until the purge", async () => {
    const context = await pair()
    queueRemove(context, "puuid-bob", 100)
    await runAll(context, () => 100)
    expect(squadRow(context, 1, "puuid-bob")).toMatchObject({ status: "removed", removedAt: 100 })
    expect(player(context, "puuid-bob")).toMatchObject({ status: "removed", removedAt: 100 })
    expect(enqueuePurgesDue(context.db, () => 100 + REMOVAL_GRACE_MS - 1)).toBe(0)
    expect(enqueuePurgesDue(context.db, () => 100 + REMOVAL_GRACE_MS)).toBe(1) // purge itself is covered by purge.test.ts
  })

  it("removing a player another Squad tracks keeps them syncing, with no purge", async () => {
    const context = await pair()
    queueAdd(context, "bob#1", 2, 2)
    await runAll(context)
    queueRemove(context, "puuid-bob", 100)
    await runAll(context, () => 100)
    expect(squadRow(context, 1, "puuid-bob")).toMatchObject({ status: "removed" })
    expect(squadRow(context, 2, "puuid-bob")).toMatchObject({ status: "active" })
    expect(player(context, "puuid-bob")).toMatchObject({ status: "active", removedAt: null })
    expect(enqueuePurgesDue(context.db, () => 100 + 10 * REMOVAL_GRACE_MS)).toBe(0)
  })

  it("the purge starts once the last Squad removes them, 24 h after the latest removal", async () => {
    const context = await pair()
    queueAdd(context, "bob#1", 2, 2)
    await runAll(context)
    queueRemove(context, "puuid-bob", 100, 1)
    queueRemove(context, "puuid-bob", 500, 2)
    await runAll(context, () => 500)
    expect(player(context, "puuid-bob")).toMatchObject({ status: "removed", removedAt: 500 })
    expect(enqueuePurgesDue(context.db, () => 100 + REMOVAL_GRACE_MS)).toBe(0) // the first removal alone would be due
    expect(enqueuePurgesDue(context.db, () => 500 + REMOVAL_GRACE_MS)).toBe(1)
  })

  it("undo within 24 h (add_player for the same Riot ID) restores with no API call", async () => {
    const context = await pair()
    queueRemove(context, "puuid-bob", 100)
    await runAll(context, () => 100)
    context.getAccount.mockClear()
    queueAdd(context, "bob#1", 200)
    await runAll(context, () => 100 + REMOVAL_GRACE_MS - 1)
    expect(context.getAccount).not.toHaveBeenCalled()
    expect(squadRow(context, 1, "puuid-bob")).toMatchObject({ status: "active", removedAt: null })
    expect(player(context, "puuid-bob")).toMatchObject({ status: "active", removedAt: null })
  })

  it("after 24 h the stale data is purged first and the player registers as new", async () => {
    const context = await pair()
    queueRemove(context, "puuid-bob", 100)
    await runAll(context, () => 100)
    queueAdd(context, "bob#1", 200)
    await runAll(context, () => 100 + REMOVAL_GRACE_MS)
    expect(context.getAccount).toHaveBeenCalledWith("bob", "1")
    expect(player(context, "puuid-bob")).toMatchObject({ status: "active", backfillDoneAt: null })
    expect(squadRow(context, 1, "puuid-bob")).toMatchObject({ status: "active" })
  })

  it.each([
    ["within the undo period keeps", REMOVAL_GRACE_MS - 1, "puuid-bob"],
    ["after the undo period clears", REMOVAL_GRACE_MS, null],
  ])("re-adding a player another Squad still tracks %s this Squad's link only", async (_label, elapsed, expectedLink) => {
    const context = await pair()
    queueAdd(context, "bob#1", 2, 2)
    await runAll(context)
    context.db.insert(users).values({ id: "ann", name: "ann", email: "ann@example.test", createdAt: new Date(0), updatedAt: new Date(0) }).run()
    context.db.insert(squadMembers).values([1, 2].map((squadId) => ({ squadId, userId: "ann", role: "member" as const, linkedPuuid: "puuid-bob", joinedAt: 0 }))).run()
    queueRemove(context, "puuid-bob", 100)
    await runAll(context, () => 100)
    queueAdd(context, "bob#1", 200)
    await runAll(context, () => 100 + elapsed)
    expect(squadRow(context, 1, "puuid-bob")).toMatchObject({ status: "active", removedAt: null })
    expect(context.db.select().from(squadMembers).orderBy(squadMembers.squadId).all().map((row) => row.linkedPuuid)).toEqual([expectedLink, "puuid-bob"])
  })

  it("re-running a removal interrupted before the players refresh heals players.status", async () => {
    const context = await pair()
    context.db.update(squadPlayers).set({ status: "removed", removedAt: 100 }).where(eq(squadPlayers.puuid, "puuid-bob")).run() // crash window: Squad row written, players not
    expect(player(context, "puuid-bob")).toMatchObject({ status: "active" })
    queueRemove(context, "puuid-bob", 100)
    await runAll(context, () => 200)
    expect(jobStatuses(context, "remove_player")).toEqual(["done"])
    expect(player(context, "puuid-bob")).toMatchObject({ status: "removed", removedAt: 100 })
  })

  it("rejects removing a player this Squad does not track, even if another Squad does", async () => {
    const context = await pair()
    queueRemove(context, "puuid-nobody", 100)
    queueRemove(context, "puuid-bob", 101, 2)
    await runAll(context, () => 100)
    expect(jobStatuses(context, "remove_player")).toEqual(["failed", "failed"])
    expect(context.db.select().from(players).all().map((row) => row.status)).toEqual(["active", "active"])
  })
})

describe("payload validation and restart recovery", () => {
  const insertJob = (context: Context, values: Partial<typeof syncJobs.$inferInsert>) =>
    context.db.insert(syncJobs).values({ kind: "add_player", squadId: 1, status: "pending", createdAt: 0, ...values }).run()

  it("fails a bad Riot ID, a bad region or a missing puuid without calling the API", async () => {
    const context = setup()
    insertJob(context, { payload: { riotId: "no-tag", region: "ap" } })
    insertJob(context, { payload: { riotId: "ana#1", region: "mars" }, createdAt: 1 })
    insertJob(context, { kind: "remove_player", createdAt: 2 })
    await runAll(context)
    expect(context.getAccount).not.toHaveBeenCalled()
    const jobs = context.db.select().from(syncJobs).all()
    expect(jobs.map((job) => job.status)).toEqual(["failed", "failed", "failed"])
    expect(jobs.map((job) => job.error)).toEqual([
      "add_player job has an invalid Riot ID (expected Name#Tag)",
      "add_player job has an invalid region",
      "remove_player job has no puuid",
    ])
  })

  it("a player job left running at restart is reset to pending and then completes", async () => {
    const context = setup()
    insertJob(context, { payload: { riotId: "ana#1", region: "ap" }, status: "running" })
    const stop = startWorkerLoop(context.db, context.henrik, { pollMs: 1_000_000, intervalMs: 1_000_000 })
    stop()
    expect(jobStatuses(context, "add_player")).toEqual(["pending"])
    await runAll(context)
    expect(jobStatuses(context, "add_player")).toEqual(["done"])
  })

  const startRecovery = (context: Context) => startWorkerLoop(context.db, context.henrik, { pollMs: 1_000_000, intervalMs: 1_000_000 })()

  it("a remove_player left running after the removal ends done on re-run, data unchanged; an unknown puuid still fails", async () => {
    const context = setup()
    queueAdd(context, "ana#1")
    queueAdd(context, "bob#1", 1)
    await runAll(context)
    context.db.update(squadPlayers).set({ status: "removed", removedAt: 100 }).where(eq(squadPlayers.puuid, "puuid-bob")).run()
    context.db.update(players).set({ status: "removed", removedAt: 100 }).where(eq(players.puuid, "puuid-bob")).run()
    insertJob(context, { kind: "remove_player", puuid: "puuid-bob", status: "running", createdAt: 2 })
    insertJob(context, { kind: "remove_player", puuid: "puuid-nobody", status: "running", createdAt: 3 })
    startRecovery(context)
    expect(jobStatuses(context, "remove_player")).toEqual(["pending", "pending"])
    await runAll(context, () => 500)
    expect(jobStatuses(context, "remove_player")).toEqual(["done", "failed"])
    expect(player(context, "puuid-bob")).toMatchObject({ status: "removed", removedAt: 100 })
  })

  it("an unresolvable re-add of an expired removed player leaves its data intact", async () => {
    const context = setup()
    vi.spyOn(console, "warn").mockImplementation(() => {})
    queueAdd(context, "ana#1")
    queueAdd(context, "bob#1", 1)
    await runAll(context)
    queueRemove(context, "puuid-bob", 100)
    await runAll(context, () => 100)
    context.getAccount.mockRejectedValueOnce(new Error("api down"))
    queueAdd(context, "bob#1", 200)
    await runAll(context, () => 100 + REMOVAL_GRACE_MS)
    expect(player(context, "puuid-bob")).toMatchObject({ status: "removed", removedAt: 100 })
    expect(squadRow(context, 1, "puuid-bob")).toMatchObject({ status: "removed" })
    expect(context.db.select().from(playerAliases).where(eq(playerAliases.puuid, "puuid-bob")).all()).toHaveLength(1)
  })
})

describe("delete_squad (Removal rule)", () => {
  it("purges only players no other Squad tracks, 24 h after; shared players keep syncing", async () => {
    const context = setup()
    queueAdd(context, "ana#1") // Squad 1 only
    queueAdd(context, "bob#1", 1) // shared with Squad 2
    await runAll(context)
    queueAdd(context, "bob#1", 2, 2)
    await runAll(context)
    context.db.insert(syncJobs).values({ kind: "delete_squad", squadId: 1, status: "pending", createdAt: 100 }).run()
    await runAll(context, () => 100)
    expect(context.db.select().from(squads).all().map((row) => row.id)).toEqual([2])
    expect(player(context, "puuid-ana")).toMatchObject({ status: "removed", removedAt: 100 })
    expect(player(context, "puuid-bob")).toMatchObject({ status: "active", removedAt: null })
    expect(getActiveTrackedPuuids(context.db)).toEqual(["puuid-bob"])
    expect(enqueuePurgesDue(context.db, () => 100 + REMOVAL_GRACE_MS - 1)).toBe(0)
    expect(enqueuePurgesDue(context.db, () => 100 + REMOVAL_GRACE_MS)).toBe(1)
    expect(context.db.select().from(syncJobs).where(eq(syncJobs.kind, "purge")).get()?.puuid).toBe("puuid-ana")
  })
})
