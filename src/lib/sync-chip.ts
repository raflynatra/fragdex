import type { SyncJobRow } from "@/db/sync-status"

export function formatAgo(timestampMs: number, nowMs: number) {
  const minutes = Math.floor((nowMs - timestampMs) / 60_000)
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`
}

export function kindLabel(kind: SyncJobRow["kind"]) {
  const labels: Record<SyncJobRow["kind"], string> = { sync: "Sync", backfill: "Backfill", purge: "Purge", add_player: "Add player", remove_player: "Remove player", set_admin: "Set admin" }
  return labels[kind]
}

/** Progress text for a job, e.g. "Backfilling · 340 saved". Total is unknown, so no "n/total". */
export function describeProgress(job: Pick<SyncJobRow, "kind" | "status" | "progress">) {
  const label = kindLabel(job.kind)
  if (job.status === "pending") return `${label} queued`
  const saved = job.progress?.matchesSaved
  const activeLabel = job.kind === "backfill" ? "Backfilling" : label
  return saved == null ? `${label} running` : `${activeLabel} · ${saved} saved`
}

export function chipText(activeJob: SyncJobRow | null, lastSyncedAt: number | null, nowMs: number) {
  if (activeJob) return describeProgress(activeJob)
  return lastSyncedAt == null ? "not synced yet" : `synced ${formatAgo(lastSyncedAt, nowMs)}`
}

/** Header banner lines. A failed add_player is left out: the Players page already shows it as its own error row, so it would be announced twice. */
export function bannerMessages(failedJob: Pick<SyncJobRow, "kind" | "error"> | null, configError: string | null) {
  const messages: string[] = []
  if (failedJob && failedJob.kind !== "add_player") messages.push(`${kindLabel(failedJob.kind)} failed: ${failedJob.error ?? "unknown error"}`)
  if (configError) messages.push(`Setup problem: ${configError}`)
  return messages
}
