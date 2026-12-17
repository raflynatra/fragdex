import { Suspense } from "react"
import { requireSquadAccess } from "@/lib/squad-access"
import { openDatabase } from "@/db/connection"
import { readConfigError, readConfigStatus } from "@/config/config-status"
import { getSquadUnresolvedRiotIds, readSyncStatusSafely } from "@/db/sync-status"
import { bannerMessages, chipText } from "@/lib/sync-chip"
import { SyncBanner } from "./sync-banner"
import { SyncChip } from "./sync-chip"

/** The Squad's own status: its jobs and its Riot IDs only (the layout already refused non-members; this re-checks for the squadId). */
async function loadStatus(squadSlug: string) {
  const { squadId } = await requireSquadAccess(squadSlug)
  return { status: readSyncStatusSafely(squadId), squadId, nowMs: Date.now() }
}

function readSquadUnresolvedRiotIds(squadId: number) {
  const unresolvedRiotIds = readConfigStatus().unresolvedRiotIds
  if (!unresolvedRiotIds.length) return []
  try {
    const { sqlite, db } = openDatabase()
    try {
      return getSquadUnresolvedRiotIds(db, squadId, unresolvedRiotIds)
    } finally {
      sqlite.close()
    }
  } catch {
    return []
  }
}

async function SyncChipLoader({ squadSlug }: { squadSlug: string }) {
  const { status, squadId, nowMs } = await loadStatus(squadSlug)
  return (
    <SyncChip
      chipLabel={chipText(status?.activeJob ?? null, status?.lastSyncedAt ?? null, nowMs)}
      isActive={status?.activeJob != null}
      recentJobs={status?.recentJobs ?? []}
      unresolvedRiotIds={readSquadUnresolvedRiotIds(squadId)}
      nowMs={nowMs}
      squadSlug={squadSlug}
    />
  )
}

async function SyncBannerLoader({ squadParams }: { squadParams: Promise<{ squadSlug: string }> }) {
  const { squadSlug } = await squadParams
  const { status } = await loadStatus(squadSlug)
  const messages = bannerMessages(status?.failedJob ?? null, readConfigError())
  return messages.length ? <SyncBanner messages={messages} /> : null
}

export function SyncHeaderChip({ squadSlug }: { squadSlug: string }) {
  return (
    <Suspense fallback={<span className="font-mono text-xs text-muted-foreground">…</span>}>
      <SyncChipLoader squadSlug={squadSlug} />
    </Suspense>
  )
}

export function SyncHeaderBanner({ squadParams }: { squadParams: Promise<{ squadSlug: string }> }) {
  return (
    <Suspense fallback={null}>
      <SyncBannerLoader squadParams={squadParams} />
    </Suspense>
  )
}
