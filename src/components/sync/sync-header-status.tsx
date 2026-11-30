import { Suspense } from "react"
import { connection } from "next/server"
import { readConfigError } from "@/config/config-status"
import { openDatabase } from "@/db/connection"
import { getSyncStatus } from "@/db/sync-status"
import { chipText, kindLabel } from "@/lib/sync-chip"
import { SyncBanner } from "./sync-banner"
import { SyncChip } from "./sync-chip"

async function loadStatus() {
  await connection() // request-time read: no build-time DB dependence
  const { sqlite, db } = openDatabase()
  try {
    return { status: getSyncStatus(db), nowMs: Date.now() }
  } finally {
    sqlite.close()
  }
}

async function SyncChipLoader() {
  const { status, nowMs } = await loadStatus()
  return (
    <SyncChip
      chipLabel={chipText(status.activeJob, status.lastSyncedAt, nowMs)}
      isActive={status.activeJob != null}
      recentJobs={status.recentJobs}
      nowMs={nowMs}
    />
  )
}

async function SyncBannerLoader() {
  const { status } = await loadStatus()
  const messages: string[] = []
  if (status.failedJob) messages.push(`${kindLabel(status.failedJob.kind)} failed: ${status.failedJob.error ?? "unknown error"}`)
  const configError = readConfigError()
  if (configError) messages.push(`Invalid config: ${configError}`)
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
