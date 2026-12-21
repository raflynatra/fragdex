import { Suspense } from "react"
import { requireSquadAccess } from "@/lib/squad-access"
import { openDatabase } from "@/db/connection"
import { readConfigError, readConfigStatus } from "@/config/config-status"
import { getSquadUnresolvedRiotIds, readSyncStatusSafely } from "@/db/sync-status"
import { bannerMessages, chipText } from "@/lib/sync-chip"
import { getSquadApiKeyView, isSquadSyncPaused } from "@/db/squad-api-keys"
import { ApiKeyBanner, SyncBanner } from "./sync-banner"
import { SyncChip } from "./sync-chip"

/** The Squad's own status: its jobs and its Riot IDs only (the layout already refused non-members; this re-checks for the squadId). */
async function loadStatus(squadSlug: string) {
  const { squadId, role } = await requireSquadAccess(squadSlug)
  return { status: readSyncStatusSafely(squadId), squadId, role, nowMs: Date.now() }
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

/** What the chrome says about the Squad's key: the Owner sees missing or rejected with a Settings link; a Member only "paused", never key details. */
function readApiKeyNotice(squadId: number, role: "owner" | "member"): { message: string; isOwner: boolean } | null {
  try {
    const { sqlite, db } = openDatabase()
    try {
      if (role === "owner") {
        const keyView = getSquadApiKeyView(db, squadId)
        if (!keyView) return { message: "API Key missing: this Squad can't sync until you add one.", isOwner: true }
        return keyView.status === "invalid" ? { message: "API Key rejected: syncing is paused until you replace it.", isOwner: true } : null
      }
      return isSquadSyncPaused(db, squadId) ? { message: "Syncs paused: the Squad's API Key needs attention. Ask the Owner.", isOwner: false } : null
    } finally {
      sqlite.close()
    }
  } catch {
    return null
  }
}

async function SyncBannerLoader({ squadParams }: { squadParams: Promise<{ squadSlug: string }> }) {
  const { squadSlug } = await squadParams
  const { status, squadId, role } = await loadStatus(squadSlug)
  const messages = bannerMessages(status?.failedJob ?? null, readConfigError())
  const keyNotice = readApiKeyNotice(squadId, role)
  return (
    <>
      {keyNotice && <ApiKeyBanner message={keyNotice.message} settingsHref={keyNotice.isOwner ? `/s/${squadSlug}/settings?tab=api-key` : undefined} />}
      {messages.length > 0 && <SyncBanner messages={messages} />}
    </>
  )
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
