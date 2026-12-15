import { and, desc, eq, inArray, isNotNull, max, ne, sql } from "drizzle-orm"
import { openDatabase } from "@/db/connection"
import { syncJobs } from "@/db/schema"
import type { Database } from "@/worker/normalize/raw-store"

export type SyncJobRow = typeof syncJobs.$inferSelect

export type SyncStatus = {
  recentJobs: SyncJobRow[]
  /** The job being worked on now (running first, else the oldest pending). */
  activeJob: SyncJobRow | null
  /** Finish time of the newest successful sync. */
  lastSyncedAt: number | null
  /** Set only when the newest finished job failed. add_player jobs are ignored: the Players page shows their failure as its own error row. */
  failedJob: SyncJobRow | null
}

const RECENT_JOB_COUNT = 5

export function getSyncStatus(db: Database): SyncStatus {
  const recentJobs = db.select().from(syncJobs).orderBy(desc(syncJobs.id)).limit(RECENT_JOB_COUNT).all()
  const activeJob =
    db.select().from(syncJobs).where(eq(syncJobs.status, "running")).orderBy(desc(syncJobs.id)).get() ??
    db.select().from(syncJobs).where(eq(syncJobs.status, "pending")).orderBy(syncJobs.id).get() ??
    null
  const lastSync = db.select({ finishedAt: syncJobs.finishedAt }).from(syncJobs)
    .where(and(eq(syncJobs.kind, "sync"), eq(syncJobs.status, "done"), isNotNull(syncJobs.finishedAt)))
    .orderBy(desc(syncJobs.finishedAt)).get()
  const newestFinished = db.select().from(syncJobs).where(and(inArray(syncJobs.status, ["done", "failed"]), ne(syncJobs.kind, "add_player"))).orderBy(desc(syncJobs.finishedAt), desc(syncJobs.id)).get()
  return {
    recentJobs,
    activeJob,
    lastSyncedAt: lastSync?.finishedAt ?? null,
    failedJob: newestFinished?.status === "failed" ? newestFinished : null,
  }
}

/** Header-safe read: any DB problem (unmigrated, missing directory) logs and yields null instead of throwing. */
export function readSyncStatusSafely(databasePath?: string): SyncStatus | null {
  try {
    const { sqlite, db } = openDatabase(databasePath)
    try {
      return getSyncStatus(db)
    } finally {
      sqlite.close()
    }
  } catch (error) {
    console.error("[sync-status] could not read sync status:", error instanceof Error ? error.message : error)
    return null
  }
}

/** Cheap change marker for live refresh: moves when a job is queued, starts or finishes. */
export function getLatestJobMarker(db: Database): string {
  const row = db
    .select({
      newestId: max(syncJobs.id),
      newestFinishedAt: max(syncJobs.finishedAt),
      openJobs: sql<number>`count(case when ${syncJobs.status} in ('pending', 'running') then 1 end)`,
    })
    .from(syncJobs)
    .get()
  return `${row?.newestId ?? 0}:${row?.newestFinishedAt ?? 0}:${row?.openJobs ?? 0}`
}
