import { and, desc, eq, inArray, isNotNull } from "drizzle-orm"
import { syncJobs } from "@/db/schema"
import type { Database } from "@/worker/normalize/raw-store"

export type SyncJobRow = typeof syncJobs.$inferSelect

export type SyncStatus = {
  recentJobs: SyncJobRow[]
  /** The job being worked on now (running first, else the oldest pending). */
  activeJob: SyncJobRow | null
  /** Finish time of the newest successful sync. */
  lastSyncedAt: number | null
  /** Set only when the newest finished job failed. */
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
  const newestFinished = db.select().from(syncJobs).where(inArray(syncJobs.status, ["done", "failed"])).orderBy(desc(syncJobs.id)).get()
  return {
    recentJobs,
    activeJob,
    lastSyncedAt: lastSync?.finishedAt ?? null,
    failedJob: newestFinished?.status === "failed" ? newestFinished : null,
  }
}
