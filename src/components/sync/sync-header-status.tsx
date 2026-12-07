import { Suspense } from "react"
import { connection } from "next/server"
import { readConfigError, readConfigStatus } from "@/config/config-status"
import { readSyncStatusSafely } from "@/db/sync-status"
import { chipText, kindLabel } from "@/lib/sync-chip"
import { SyncBanner } from "./sync-banner"
import { SyncChip } from "./sync-chip"

async function loadStatus() {
  await connection() // request-time read: no build-time DB dependence
  return { status: readSyncStatusSafely(), nowMs: Date.now() }
}

async function SyncChipLoader() {
  const { status, nowMs } = await loadStatus()
  return (
    <SyncChip
      chipLabel={chipText(status?.activeJob ?? null, status?.lastSyncedAt ?? null, nowMs)}
      isActive={status?.activeJob != null}
      recentJobs={status?.recentJobs ?? []}
      unresolvedRiotIds={readConfigStatus().unresolvedRiotIds}
      nowMs={nowMs}
    />
  )
}

async function SyncBannerLoader() {
  const { status } = await loadStatus()
  const messages: string[] = []
  if (status?.failedJob) messages.push(`${kindLabel(status.failedJob.kind)} failed: ${status.failedJob.error ?? "unknown error"}`)
  const configError = readConfigError()
  if (configError) messages.push(`Setup problem: ${configError}`)
  return messages.length ? <SyncBanner messages={messages} /> : null
}

export function SyncHeaderChip() {
  return (
    <Suspense fallback={<span className="font-mono text-xs text-muted-foreground">…</span>}>
      <SyncChipLoader />
    </Suspense>
  )
}

export function SyncHeaderBanner() {
  return (
    <Suspense fallback={null}>
      <SyncBannerLoader />
    </Suspense>
  )
}
