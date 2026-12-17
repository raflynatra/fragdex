import { Suspense } from "react"
import { getCurrentUser } from "@/lib/session"
import { readConfigError, readConfigStatus } from "@/config/config-status"
import { readSyncStatusSafely } from "@/db/sync-status"
import { bannerMessages, chipText } from "@/lib/sync-chip"
import { SyncBanner } from "./sync-banner"
import { SyncChip } from "./sync-chip"

async function loadStatus() {
  if (!(await getCurrentUser())) return null // signed out (the sign-in page shows this header): no sync data
  return { status: readSyncStatusSafely(), nowMs: Date.now() }
}

async function SyncChipLoader({ squadSlug }: { squadSlug: string }) {
  const loaded = await loadStatus()
  if (!loaded) return null
  const { status, nowMs } = loaded
  return (
    <SyncChip
      chipLabel={chipText(status?.activeJob ?? null, status?.lastSyncedAt ?? null, nowMs)}
      isActive={status?.activeJob != null}
      recentJobs={status?.recentJobs ?? []}
      unresolvedRiotIds={readConfigStatus().unresolvedRiotIds}
      nowMs={nowMs}
      squadSlug={squadSlug}
    />
  )
}

async function SyncBannerLoader() {
  const loaded = await loadStatus()
  if (!loaded) return null
  const { status } = loaded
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

export function SyncHeaderBanner() {
  return (
    <Suspense fallback={null}>
      <SyncBannerLoader />
    </Suspense>
  )
}
