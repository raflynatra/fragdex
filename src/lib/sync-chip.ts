import type { SyncJobRow } from "@/db/sync-status"

export function formatAgo(timestampMs: number, nowMs: number) {
  const minutes = Math.floor((nowMs - timestampMs) / 60_000)
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`
}

export function kindLabel(kind: SyncJobRow["kind"]) {
  return kind === "backfill" ? "Backfill" : kind === "purge" ? "Purge" : "Sync"
}

/** Progress text for a job, e.g. "Backfill · 340 saved". Total is unknown, so no "n/total". */
export function describeProgress(job: Pick<SyncJobRow, "kind" | "status" | "progress">) {
  const label = kindLabel(job.kind)
  if (job.status === "pending") return `${label} queued`
  const saved = job.progress?.matchesSaved
  return saved == null ? `${label} running` : `${label} · ${saved} saved`
}

export function chipText(activeJob: SyncJobRow | null, lastSyncedAt: number | null, nowMs: number) {
  if (activeJob) return describeProgress(activeJob)
  return lastSyncedAt == null ? "not synced yet" : `synced ${formatAgo(lastSyncedAt, nowMs)}`
}
