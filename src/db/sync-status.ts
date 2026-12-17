import { and, desc, eq, inArray, isNotNull, isNull, max, ne, or, sql } from "drizzle-orm"
import { openDatabase } from "@/db/connection"
import { squadPlayers, syncJobs } from "@/db/schema"
import type { Database } from "@/worker/normalize/raw-store"

export type SyncJobRow = typeof syncJobs.$inferSelect

export type SyncStatus = {
  recentJobs: SyncJobRow[]
  /** The job being worked on now (running first, else the oldest pending). */
  activeJob: SyncJobRow | null
  /** Finish time of the newest successful sync. */
  lastSyncedAt: number | null
  /** Set only when the newest finished job failed. add_player jobs are ignored: Settings shows their failure as its own error row. */
  failedJob: SyncJobRow | null
}

const RECENT_JOB_COUNT = 5

/**
 * The jobs one Squad may see (ADR-007): its own add/remove/sync jobs, the scheduled Syncs (no Squad, "all"), and the Backfills and
 * purges of its players. Other Squads' jobs never show, so their timing and Riot IDs stay private.
 */
const jobsOfSquad = (db: Database, squadId: number) =>
  and(
    ne(syncJobs.kind, "verify_key"), // key checks are the Owner's business (Settings), not a Member-visible job
    or(
      eq(syncJobs.squadId, squadId),
      and(isNull(syncJobs.squadId), or(eq(syncJobs.kind, "sync"), inArray(syncJobs.puuid, db.select({ puuid: squadPlayers.puuid }).from(squadPlayers).where(eq(squadPlayers.squadId, squadId))))),
    ),
  )

/** Riot IDs of the config status file that this Squad tried to add (the file is global; other Squads' failed lookups are not shown). */
export function getSquadUnresolvedRiotIds(db: Database, squadId: number, unresolvedRiotIds: string[]) {
  if (!unresolvedRiotIds.length) return []
  const addedRiotIds = new Set(db.select({ payload: syncJobs.payload }).from(syncJobs).where(and(eq(syncJobs.kind, "add_player"), eq(syncJobs.status, "failed"), eq(syncJobs.squadId, squadId))).all()
    .map((job) => job.payload?.riotId.toLowerCase()))
  return unresolvedRiotIds.filter((riotId) => addedRiotIds.has(riotId.toLowerCase()))
}

export function getSyncStatus(db: Database, squadId: number): SyncStatus {
  const inSquad = jobsOfSquad(db, squadId)
  const recentJobs = db.select().from(syncJobs).where(inSquad).orderBy(desc(syncJobs.id)).limit(RECENT_JOB_COUNT).all()
  const activeJob =
    db.select().from(syncJobs).where(and(inSquad, eq(syncJobs.status, "running"))).orderBy(desc(syncJobs.id)).get() ??
    db.select().from(syncJobs).where(and(inSquad, eq(syncJobs.status, "pending"))).orderBy(syncJobs.id).get() ??
    null
  const lastSync = db.select({ finishedAt: syncJobs.finishedAt }).from(syncJobs)
    .where(and(inSquad, eq(syncJobs.kind, "sync"), eq(syncJobs.status, "done"), isNotNull(syncJobs.finishedAt)))
    .orderBy(desc(syncJobs.finishedAt)).get()
  const newestFinished = db.select().from(syncJobs).where(and(inSquad, inArray(syncJobs.status, ["done", "failed"]), ne(syncJobs.kind, "add_player"))).orderBy(desc(syncJobs.finishedAt), desc(syncJobs.id)).get()
  return {
    recentJobs,
    activeJob,
    lastSyncedAt: lastSync?.finishedAt ?? null,
    failedJob: newestFinished?.status === "failed" ? newestFinished : null,
  }
}

/** Header-safe read: any DB problem (unmigrated, missing directory) logs and yields null instead of throwing. */
export function readSyncStatusSafely(squadId: number, databasePath?: string): SyncStatus | null {
  try {
    const { sqlite, db } = openDatabase(databasePath)
    try {
      return getSyncStatus(db, squadId)
    } finally {
      sqlite.close()
    }
  } catch (error) {
    console.error("[sync-status] could not read sync status:", error instanceof Error ? error.message : error)
    return null
  }
}

/** Cheap change marker for live refresh: moves when one of the Squad's jobs is queued, starts or finishes. */
export function getLatestJobMarker(db: Database, squadId: number): string {
  const row = db
    .select({
      newestId: max(syncJobs.id),
      newestFinishedAt: max(syncJobs.finishedAt),
      openJobs: sql<number>`count(case when ${syncJobs.status} in ('pending', 'running') then 1 end)`,
    })
    .from(syncJobs)
    .where(jobsOfSquad(db, squadId))
    .get()
  return `${row?.newestId ?? 0}:${row?.newestFinishedAt ?? 0}:${row?.openJobs ?? 0}`
}
