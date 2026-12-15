import { eq } from "drizzle-orm"
import { afterEach, describe, expect, it, vi } from "vitest"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { playerAliases, players, syncJobs } from "@/db/schema"
import type { HenrikClient } from "@/lib/henrikdev/client"
import { enqueuePurgesDue, REMOVAL_GRACE_MS } from "./purge"
import { configStatus } from "./reconcile"
import { processNextJob, startWorkerLoop } from "./sync"

const puuidsByName: Record<string, string> = { ana: "puuid-ana", bob: "puuid-bob" }

function setup() {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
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
const queueAdd = (context: Context, riotId: string, now = 0) =>
  context.db.insert(syncJobs).values({ kind: "add_player", payload: { riotId, region: "ap" }, status: "pending", createdAt: now }).run()
const queueRemove = (context: Context, puuid: string, now = 0) =>
  context.db.insert(syncJobs).values({ kind: "remove_player", puuid, status: "pending", createdAt: now }).run()
const runAll = async (context: Context, now = () => 0) => {
  while (await processNextJob(context.db, context.henrik, now));
}
const jobStatuses = (context: Context, kind: "add_player" | "remove_player" | "set_admin") =>
  context.db.select().from(syncJobs).where(eq(syncJobs.kind, kind)).all().map((job) => job.status)

describe("add_player", () => {
  it("resolves, registers (the first player becomes admin) and queues a Backfill", async () => {
    const context = setup()
    queueAdd(context, "ana#1")
    queueAdd(context, "bob#1", 1)
    await runAll(context)
    expect(context.db.select().from(players).all().map((player) => [player.puuid, player.isAdmin])).toEqual([["puuid-ana", true], ["puuid-bob", false]])
    expect(context.db.select().from(syncJobs).where(eq(syncJobs.kind, "backfill")).all()).toHaveLength(2)
    expect(jobStatuses(context, "add_player")).toEqual(["done", "done"])
  })

  it("an unresolvable Riot ID changes nothing, fails the job and surfaces the warning; a later success clears it", async () => {
    const context = setup()
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    queueAdd(context, "ghost#1")
    await runAll(context)
    expect(context.db.select().from(players).all()).toHaveLength(0)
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

  it("adding an active player again is a no-op that keeps the admin flag", async () => {
    const context = setup()
    queueAdd(context, "ana#1")
    await runAll(context)
    context.getAccount.mockClear()
    queueAdd(context, "ANA#1", 1)
    await runAll(context)
    expect(context.getAccount).not.toHaveBeenCalled()
    expect(context.db.select().from(players).get()).toMatchObject({ isAdmin: true })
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
    expect(context.db.select().from(players).where(eq(players.puuid, "puuid-bob")).get()).toMatchObject({ status: "removed", removedAt: 100 })
    expect(enqueuePurgesDue(context.db, () => 100 + REMOVAL_GRACE_MS - 1)).toBe(0)
    expect(enqueuePurgesDue(context.db, () => 100 + REMOVAL_GRACE_MS)).toBe(1) // purge itself is covered by purge.test.ts
  })

  it("undo within 24 h (add_player for the same Riot ID) restores with no API call", async () => {
    const context = await pair()
    queueRemove(context, "puuid-bob", 100)
    await runAll(context, () => 100)
    context.getAccount.mockClear()
    queueAdd(context, "bob#1", 200)
    await runAll(context, () => 100 + REMOVAL_GRACE_MS - 1)
    expect(context.getAccount).not.toHaveBeenCalled()
    expect(context.db.select().from(players).where(eq(players.puuid, "puuid-bob")).get()).toMatchObject({ status: "active", removedAt: null })
  })

  it("after 24 h the stale data is purged first and the player registers as new", async () => {
    const context = await pair()
    queueRemove(context, "puuid-bob", 100)
    await runAll(context, () => 100)
    queueAdd(context, "bob#1", 200)
    await runAll(context, () => 100 + REMOVAL_GRACE_MS)
    expect(context.getAccount).toHaveBeenCalledWith("bob", "1")
    expect(context.db.select().from(players).where(eq(players.puuid, "puuid-bob")).get()).toMatchObject({ status: "active", backfillDoneAt: null })
  })

  it("rejects removing the admin while others remain, and removing an unknown player", async () => {
    const context = await pair()
    queueRemove(context, "puuid-ana", 100)
    queueRemove(context, "puuid-nobody", 101)
    await runAll(context, () => 100)
    expect(jobStatuses(context, "remove_player")).toEqual(["failed", "failed"])
    expect(context.db.select().from(players).all().map((player) => player.status)).toEqual(["active", "active"])
  })
})

describe("set_admin", () => {
  it("moves the single admin flag to an active player and rejects others", async () => {
    const context = setup()
    queueAdd(context, "ana#1")
    queueAdd(context, "bob#1", 1)
    await runAll(context)
    context.db.insert(syncJobs).values({ kind: "set_admin", puuid: "puuid-bob", status: "pending", createdAt: 2 }).run()
    context.db.insert(syncJobs).values({ kind: "set_admin", puuid: "puuid-nobody", status: "pending", createdAt: 3 }).run()
    await runAll(context)
    expect(context.db.select().from(players).all().map((player) => [player.puuid, player.isAdmin])).toEqual([["puuid-ana", false], ["puuid-bob", true]])
    expect(jobStatuses(context, "set_admin")).toEqual(["done", "failed"])
  })
})

describe("payload validation and restart recovery", () => {
  const insertJob = (context: Context, values: Partial<typeof syncJobs.$inferInsert>) =>
    context.db.insert(syncJobs).values({ kind: "add_player", status: "pending", createdAt: 0, ...values }).run()

  it("fails a bad Riot ID, a bad region or a missing puuid without calling the API", async () => {
    const context = setup()
    insertJob(context, { payload: { riotId: "no-tag", region: "ap" } })
    insertJob(context, { payload: { riotId: "ana#1", region: "mars" }, createdAt: 1 })
    insertJob(context, { kind: "remove_player", createdAt: 2 })
    insertJob(context, { kind: "set_admin", createdAt: 3 })
    await runAll(context)
    expect(context.getAccount).not.toHaveBeenCalled()
    const jobs = context.db.select().from(syncJobs).all()
    expect(jobs.map((job) => job.status)).toEqual(["failed", "failed", "failed", "failed"])
    expect(jobs.map((job) => job.error)).toEqual([
      "add_player job has an invalid Riot ID (expected Name#Tag)",
      "add_player job has an invalid region",
      "remove_player job has no puuid",
      "set_admin job has no puuid",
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

  it("a remove_player left running after markRemoved ends done on re-run, data unchanged; an unknown puuid still fails", async () => {
    const context = setup()
    queueAdd(context, "ana#1")
    queueAdd(context, "bob#1", 1)
    await runAll(context)
    context.db.update(players).set({ status: "removed", removedAt: 100 }).where(eq(players.puuid, "puuid-bob")).run()
    insertJob(context, { kind: "remove_player", puuid: "puuid-bob", status: "running", createdAt: 2 })
    insertJob(context, { kind: "remove_player", puuid: "puuid-nobody", status: "running", createdAt: 3 })
    startRecovery(context)
    expect(jobStatuses(context, "remove_player")).toEqual(["pending", "pending"])
    await runAll(context, () => 500)
    expect(jobStatuses(context, "remove_player")).toEqual(["done", "failed"])
    expect(context.db.select().from(players).where(eq(players.puuid, "puuid-bob")).get()).toMatchObject({ status: "removed", removedAt: 100 })
  })

  it("a set_admin left running at restart is reset to pending and then completes", async () => {
    const context = setup()
    queueAdd(context, "ana#1")
    queueAdd(context, "bob#1", 1)
    await runAll(context)
    insertJob(context, { kind: "set_admin", puuid: "puuid-bob", status: "running", createdAt: 2 })
    startRecovery(context)
    expect(jobStatuses(context, "set_admin")).toEqual(["pending"])
    await runAll(context)
    expect(jobStatuses(context, "set_admin")).toEqual(["done"])
    expect(context.db.select().from(players).all().map((player) => [player.puuid, player.isAdmin])).toEqual([["puuid-ana", false], ["puuid-bob", true]])
  })

  it("the first player ends up admin when the add was interrupted between register and the admin assignment", async () => {
    const context = setup()
    queueAdd(context, "ana#1")
    await runAll(context)
    context.db.update(players).set({ isAdmin: false }).run() // crash state: registered, no admin yet
    insertJob(context, { payload: { riotId: "ana#1", region: "ap" }, status: "running", createdAt: 1 })
    startRecovery(context)
    await runAll(context)
    expect(context.db.select().from(players).all().map((player) => [player.puuid, player.isAdmin])).toEqual([["puuid-ana", true]])
    expect(jobStatuses(context, "add_player")).toEqual(["done", "done"])
  })

  it("re-running an add never creates a second admin", async () => {
    const context = setup()
    queueAdd(context, "ana#1")
    queueAdd(context, "bob#1", 1)
    await runAll(context)
    queueAdd(context, "bob#1", 2)
    await runAll(context)
    expect(context.db.select().from(players).all().map((player) => player.isAdmin)).toEqual([true, false])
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
    expect(context.db.select().from(players).where(eq(players.puuid, "puuid-bob")).get()).toMatchObject({ status: "removed", removedAt: 100 })
    expect(context.db.select().from(playerAliases).where(eq(playerAliases.puuid, "puuid-bob")).all()).toHaveLength(1)
  })
})
