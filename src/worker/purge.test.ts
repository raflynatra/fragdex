import { getActiveTrackedPuuids } from "@/db/tracked-players"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { eq } from "drizzle-orm"
import { afterEach, describe, expect, it, vi } from "vitest"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { matches, matchPlayers, mmrHistory, playerAliases, players, rawMatches, syncJobs } from "@/db/schema"
import { getTrackedPlayerCards } from "@/db/stats"
import type { HenrikClient } from "@/lib/henrikdev/client"
import { enqueuePurgesDue, purgePlayer, REMOVAL_GRACE_MS } from "./purge"
import { reconcileConfig } from "./reconcile"
import { enqueueBackfillIfNeeded, processNextJob, registerConfigPlayers, runSyncJob } from "./sync"

const HOUR_MS = 60 * 60_000
const temporaryDirectories: string[] = []
afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

function setup(puuidsByName: Record<string, string> = { ana: "puuid-ana", bob: "puuid-bob" }) {
  const { db, sqlite } = openDatabase(":memory:")
  migrateDatabase(db)
  const getAccount = vi.fn(async (name: string) => {
    if (!(name in puuidsByName)) throw new Error("account not found")
    return { puuid: puuidsByName[name], region: "ap", name, tag: "1" }
  })
  const getMatches = vi.fn().mockResolvedValue([])
  const getMmrHistory = vi.fn().mockResolvedValue({ history: [] })
  const henrik = { getAccount, getMatches, getMmrHistory } as unknown as HenrikClient
  return { db, sqlite, henrik, getAccount, getMatches, getMmrHistory }
}

type TestDatabase = ReturnType<typeof setup>["db"]

function configOf(riotIds: string[]) {
  return { admin: riotIds[0], players: riotIds.map((riotId) => ({ riotId, region: "ap" as const })) }
}

function addMatch(db: TestDatabase, matchId: string, playerPuuids: string[]) {
  db.insert(matches).values({ matchId, queueId: "competitive", startedAt: 1, roundsPlayed: 20 }).run()
  db.insert(rawMatches).values({ matchId, apiVersion: "v4", fetchedAt: 1, jsonGzip: Buffer.from("x") }).run()
  for (const puuid of playerPuuids) {
    db.insert(matchPlayers).values({ matchId, puuid, riotId: puuid, teamId: "Red", score: 4000, kills: 10, deaths: 5, assists: 1, headshots: 1, bodyshots: 1, legshots: 1, damageDealt: 1, damageReceived: 1 }).run()
  }
}

/** ana and bob registered; both played "shared", each also has one Match of their own, and an RR row per Match. */
async function registeredPair() {
  const context = setup()
  await registerConfigPlayers(context.db, context.henrik, configOf(["ana#1", "bob#1"]), () => 0)
  addMatch(context.db, "shared", ["puuid-ana", "puuid-bob"])
  addMatch(context.db, "ana-only", ["puuid-ana"])
  addMatch(context.db, "bob-only", ["puuid-bob"])
  for (const [puuid, matchId] of [["puuid-ana", "shared"], ["puuid-bob", "shared"], ["puuid-ana", "ana-only"], ["puuid-bob", "bob-only"]]) {
    context.db.insert(mmrHistory).values({ puuid, matchId, date: 1 }).run()
  }
  context.db.delete(syncJobs).run()
  context.getAccount.mockClear()
  return context
}

/** bob removed from the config at `removedAt`. */
async function pairWithBobRemoved(removedAt = 0) {
  const context = await registeredPair()
  await registerConfigPlayers(context.db, context.henrik, configOf(["ana#1"]), () => removedAt)
  return context
}

const BLOCK_PLAYER_DELETE = "create trigger block_player_delete before delete on players begin select raise(abort, 'boom'); end"

describe("Removal", () => {
  it("a player missing from the config is marked removed, hidden from Home and left out of Sync and Backfill", async () => {
    const { db, henrik, getMatches } = await pairWithBobRemoved(1000)
    expect(db.select().from(players).where(eq(players.puuid, "puuid-bob")).get()).toMatchObject({ status: "removed", removedAt: 1000 })
    expect(getTrackedPlayerCards(db, getActiveTrackedPuuids(db)).map((card) => card.puuid)).toEqual(["puuid-ana"])
    // A Backfill queued before removal ends without an API call; Sync only visits active players.
    db.insert(syncJobs).values({ kind: "backfill", puuid: "puuid-bob", status: "pending", createdAt: 1 }).run()
    db.insert(syncJobs).values({ kind: "sync", status: "pending", createdAt: 2 }).run()
    while (await processNextJob(db, henrik));
    expect(getMatches.mock.calls.map((call) => call[1])).not.toContain("puuid-bob")
    expect(db.select().from(syncJobs).all().every((job) => job.status === "done")).toBe(true)
  })

  it("no Backfill is queued for a removed player", async () => {
    const { db } = await pairWithBobRemoved()
    expect(enqueueBackfillIfNeeded(db, "puuid-bob")).toBe(false)
  })

  it("re-adding within 24 h restores the player with no API call and keeps their data", async () => {
    const { db, henrik, getAccount, getMatches, getMmrHistory } = await pairWithBobRemoved(1000)
    getAccount.mockClear()
    await registerConfigPlayers(db, henrik, configOf(["ana#1", "bob#1"]), () => 1000 + REMOVAL_GRACE_MS - 1)
    expect(db.select().from(players).where(eq(players.puuid, "puuid-bob")).get()).toMatchObject({ status: "active", removedAt: null })
    expect(getAccount.mock.calls.map((call) => call[0])).toEqual(["ana"]) // bob is restored from the DB, not looked up
    expect(getMatches).not.toHaveBeenCalled()
    expect(getMmrHistory).not.toHaveBeenCalled()
    expect(db.select().from(matchPlayers).where(eq(matchPlayers.puuid, "puuid-bob")).all()).toHaveLength(2)
    expect(getTrackedPlayerCards(db, getActiveTrackedPuuids(db)).map((card) => card.puuid).sort()).toEqual(["puuid-ana", "puuid-bob"])
  })

  it("re-adding after 24 h purges the stale data first and registers the player as new", async () => {
    const { db, henrik } = await pairWithBobRemoved(1000)
    await registerConfigPlayers(db, henrik, configOf(["ana#1", "bob#1"]), () => 1000 + REMOVAL_GRACE_MS)
    expect(db.select().from(players).where(eq(players.puuid, "puuid-bob")).get()).toMatchObject({ status: "active" })
    expect(db.select().from(matchPlayers).where(eq(matchPlayers.puuid, "puuid-bob")).all()).toHaveLength(1) // only the shared Match row
    expect(db.select().from(mmrHistory).where(eq(mmrHistory.puuid, "puuid-bob")).all()).toHaveLength(0)
    expect(db.select().from(matches).where(eq(matches.matchId, "bob-only")).all()).toHaveLength(0)
  })

  it("an unresolved player means nobody is marked removed", async () => {
    const { db, henrik } = await registeredPair()
    const unresolvedRiotIds = await registerConfigPlayers(db, henrik, configOf(["ana#1", "ghost#1"]), () => 1000)
    expect(unresolvedRiotIds).toEqual(["ghost#1"])
    expect(db.select().from(players).all().map((player) => player.status)).toEqual(["active", "active"])
  })

  it("an all-unresolved config (e.g. a missing API key) removes nobody", async () => {
    const { db, henrik } = await registeredPair()
    await registerConfigPlayers(db, henrik, configOf(["ghost#1", "ghost#2"]), () => 1000)
    expect(db.select().from(players).all().map((player) => player.status)).toEqual(["active", "active"])
  })

  it("an invalid or missing config file never marks or purges anyone", async () => {
    const { db, henrik } = await registeredPair()
    db.update(players).set({ status: "removed", removedAt: 0 }).where(eq(players.puuid, "puuid-bob")).run()
    const directory = mkdtempSync(path.join(tmpdir(), "fragdex-purge-"))
    temporaryDirectories.push(directory)
    const filePath = path.join(directory, "tracked-players.json")
    for (const fileContent of [null, "{ not json", JSON.stringify({ admin: "x#1", players: [] })]) {
      if (fileContent !== null) writeFileSync(filePath, fileContent)
      expect(await reconcileConfig(db, henrik, filePath, () => 10 * REMOVAL_GRACE_MS)).toBe(false)
      expect(db.select().from(players).all().map((player) => player.status)).toEqual(["active", "removed"]) // unchanged
      expect(db.select().from(syncJobs).where(eq(syncJobs.kind, "purge")).all()).toHaveLength(0)
    }
  })
})

describe("Purge", () => {
  it("deletes the player, aliases, mmr_history and unshared Matches (raw + derived), keeps the shared Match", async () => {
    const { db } = await pairWithBobRemoved()
    expect(purgePlayer(db, "puuid-bob", () => REMOVAL_GRACE_MS)).toBe(true)
    expect(db.select().from(players).all().map((player) => player.puuid)).toEqual(["puuid-ana"])
    expect(db.select().from(playerAliases).all().map((alias) => alias.puuid)).toEqual(["puuid-ana"])
    expect(db.select().from(mmrHistory).all().map((row) => row.puuid)).toEqual(["puuid-ana", "puuid-ana"])
    expect(db.select().from(matches).all().map((match) => match.matchId).sort()).toEqual(["ana-only", "shared"])
    expect(db.select().from(rawMatches).all().map((rawMatch) => rawMatch.matchId).sort()).toEqual(["ana-only", "shared"])
    expect(db.select().from(matchPlayers).where(eq(matchPlayers.matchId, "bob-only")).all()).toHaveLength(0)
    // The shared Match still renders for the remaining friend.
    expect(getTrackedPlayerCards(db, getActiveTrackedPuuids(db))).toMatchObject([{ puuid: "puuid-ana", matchCount: 2 }])
  })

  it("does nothing within 24 h, for an active player or for an unknown one", async () => {
    const { db } = await pairWithBobRemoved(1000)
    expect(purgePlayer(db, "puuid-bob", () => 1000 + REMOVAL_GRACE_MS - 1)).toBe(false)
    expect(purgePlayer(db, "puuid-ana", () => 100 * REMOVAL_GRACE_MS)).toBe(false)
    expect(purgePlayer(db, "nobody", () => 100 * REMOVAL_GRACE_MS)).toBe(false)
    expect(db.select().from(matches).all()).toHaveLength(3)
  })

  it("keeps a Match while the other player is removed within 24 h, drops it once both are past it", async () => {
    const { db } = await pairWithBobRemoved(0)
    db.update(players).set({ status: "removed", removedAt: HOUR_MS }).where(eq(players.puuid, "puuid-ana")).run() // ana still in grace when bob is purged
    purgePlayer(db, "puuid-bob", () => REMOVAL_GRACE_MS)
    expect(db.select().from(matches).all().map((match) => match.matchId).sort()).toEqual(["ana-only", "shared"])
    purgePlayer(db, "puuid-ana", () => REMOVAL_GRACE_MS + HOUR_MS)
    expect(db.select().from(matches).all()).toHaveLength(0)
    expect(db.select().from(rawMatches).all()).toHaveLength(0)
  })

  it("is transactional: a failure part-way rolls everything back", async () => {
    const { db, sqlite } = await pairWithBobRemoved()
    sqlite.exec(BLOCK_PLAYER_DELETE)
    expect(() => purgePlayer(db, "puuid-bob", () => REMOVAL_GRACE_MS)).toThrow(/boom/)
    expect(db.select().from(matches).all()).toHaveLength(3)
    expect(db.select().from(rawMatches).all()).toHaveLength(3)
    expect(db.select().from(mmrHistory).all()).toHaveLength(4)
    expect(db.select().from(playerAliases).all()).toHaveLength(2)
    expect(db.select().from(players).all()).toHaveLength(2)
  })

  it("the worker queues one purge per due player and claims it; a failed purge is retried at the next interval", async () => {
    const { db, sqlite, henrik } = await pairWithBobRemoved()
    const dueNow = () => REMOVAL_GRACE_MS
    expect(enqueuePurgesDue(db, () => REMOVAL_GRACE_MS - 1)).toBe(0)
    expect(enqueuePurgesDue(db, dueNow)).toBe(1)
    expect(enqueuePurgesDue(db, dueNow)).toBe(0) // already open
    sqlite.exec(BLOCK_PLAYER_DELETE)
    await processNextJob(db, henrik, dueNow)
    expect(db.select().from(syncJobs).where(eq(syncJobs.kind, "purge")).get()).toMatchObject({ status: "failed", error: expect.stringContaining("boom") })
    expect(db.select().from(players).all()).toHaveLength(2)
    sqlite.exec("drop trigger block_player_delete")
    expect(enqueuePurgesDue(db, dueNow)).toBe(1)
    await processNextJob(db, henrik, dueNow)
    expect(db.select().from(players).all().map((player) => player.puuid)).toEqual(["puuid-ana"])
  })

  it("a purge queued before a re-add is a no-op", async () => {
    const { db, henrik } = await pairWithBobRemoved()
    enqueuePurgesDue(db, () => REMOVAL_GRACE_MS)
    db.update(players).set({ status: "active", removedAt: null }).where(eq(players.puuid, "puuid-bob")).run()
    await processNextJob(db, henrik, () => REMOVAL_GRACE_MS)
    expect(db.select().from(players).all()).toHaveLength(2)
    expect(db.select().from(matches).all()).toHaveLength(3)
  })
})

describe("Sync of a removed player", () => {
  it("a targeted Sync job skips a removed player", async () => {
    const { db, henrik, getMatches } = await pairWithBobRemoved(1)
    const [{ id }] = db.insert(syncJobs).values({ kind: "sync", puuid: "puuid-bob", status: "running", createdAt: 1 }).returning({ id: syncJobs.id }).all()
    await runSyncJob(db, henrik, id)
    expect(getMatches).not.toHaveBeenCalled()
  })
})
