import { and, eq, inArray, isNotNull, lte, ne, or, gt } from "drizzle-orm"
import { matchPlayers, matches, mmrHistory, playerAliases, playerInvites, players, rawMatches, squadMembers, squadPlayers, syncJobs } from "@/db/schema"
import type { Database } from "./normalize/raw-store"

export const REMOVAL_GRACE_MS = 24 * 60 * 60_000 // FR-3

/** Marks active players as removed everywhere (hidden, not synced; used by the one-time config import). Their data stays until a purge after the grace period. */
export function markRemoved(db: Database, puuids: string[], now: () => number = Date.now) {
  if (!puuids.length) return
  db.update(players).set({ status: "removed", removedAt: now() }).where(inArray(players.puuid, puuids)).run()
}

/**
 * Deletes a removed player past the grace period, in one transaction: the player row, aliases, MMR history and
 * every Match (raw + derived) no other active or within-grace removed player appears in. Returns false (no-op)
 * when the player is gone, active again or still within the grace period.
 */
export function purgePlayer(db: Database, puuid: string, now: () => number = Date.now) {
  return db.transaction((tx) => {
    const player = tx.select().from(players).where(eq(players.puuid, puuid)).get()
    const graceEndsBefore = now() - REMOVAL_GRACE_MS
    if (!player || player.status !== "removed" || player.removedAt == null || player.removedAt > graceEndsBefore) return false
    const keptPuuids = tx.select({ puuid: players.puuid }).from(players)
      .where(and(ne(players.puuid, puuid), or(eq(players.status, "active"), gt(players.removedAt, graceEndsBefore)))).all().map((row) => row.puuid)
    const playedMatchIds = tx.select({ matchId: matchPlayers.matchId }).from(matchPlayers).where(eq(matchPlayers.puuid, puuid)).all().map((row) => row.matchId)
    const sharedMatchIds = new Set(
      playedMatchIds.length && keptPuuids.length
        ? tx.select({ matchId: matchPlayers.matchId }).from(matchPlayers)
          .where(and(inArray(matchPlayers.matchId, playedMatchIds), inArray(matchPlayers.puuid, keptPuuids))).all().map((row) => row.matchId)
        : [],
    )
    // ponytail: one IN list per table; fine for a few hundred Matches, chunk it if SQLite's variable limit ever bites.
    const unsharedMatchIds = playedMatchIds.filter((matchId) => !sharedMatchIds.has(matchId))
    if (unsharedMatchIds.length) {
      tx.delete(matches).where(inArray(matches.matchId, unsharedMatchIds)).run() // derived rows cascade
      tx.delete(rawMatches).where(inArray(rawMatches.matchId, unsharedMatchIds)).run()
    }
    tx.delete(mmrHistory).where(eq(mmrHistory.puuid, puuid)).run()
    tx.delete(playerAliases).where(eq(playerAliases.puuid, puuid)).run()
    tx.delete(squadPlayers).where(eq(squadPlayers.puuid, puuid)).run() // purged: no Undo left in any Squad
    tx.update(squadMembers).set({ linkedPuuid: null }).where(eq(squadMembers.linkedPuuid, puuid)).run() // or re-adding the player would revive old links
    tx.delete(playerInvites).where(eq(playerInvites.puuid, puuid)).run()
    tx.delete(players).where(eq(players.puuid, puuid)).run()
    return true
  })
}

/** Queues one purge per removed player past the grace period, unless one is already pending/running. Returns how many were queued. */
export function enqueuePurgesDue(db: Database, now: () => number = Date.now) {
  const due = db.select({ puuid: players.puuid }).from(players)
    .where(and(eq(players.status, "removed"), isNotNull(players.removedAt), lte(players.removedAt, now() - REMOVAL_GRACE_MS))).all()
  let queued = 0
  for (const { puuid } of due) {
    const open = db.select({ id: syncJobs.id }).from(syncJobs)
      .where(and(eq(syncJobs.kind, "purge"), eq(syncJobs.puuid, puuid), inArray(syncJobs.status, ["pending", "running"]))).get()
    if (open) continue
    db.insert(syncJobs).values({ kind: "purge", puuid, status: "pending", createdAt: now() }).run()
    queued++
  }
  return queued
}

/** Runs one claimed purge job. Ends done or failed (a failed purge rolled back; the next interval queues another). */
export function runPurgeJob(db: Database, jobId: number, now: () => number = Date.now) {
  const job = db.select().from(syncJobs).where(eq(syncJobs.id, jobId)).get()!
  try {
    purgePlayer(db, job.puuid ?? "", now)
    db.update(syncJobs).set({ status: "done", finishedAt: now() }).where(eq(syncJobs.id, jobId)).run()
  } catch (error) {
    db.update(syncJobs).set({ status: "failed", error: error instanceof Error ? error.message : String(error), finishedAt: now() }).where(eq(syncJobs.id, jobId)).run()
  }
}
