import { Suspense } from "react"
import Link from "next/link"
import { getCurrentUser } from "@/lib/session"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { openDatabase } from "@/db/connection"
import { eq } from "drizzle-orm"
import { players } from "@/db/schema"
import { getLinkedPlayer, getSquadAccess, LEGACY_SQUAD_SLUG } from "@/db/squads"
import { AdminMenu } from "./admin-menu"
import { LiveRefresh } from "@/components/sync/live-refresh"
import { SyncHeaderBanner, SyncHeaderChip } from "@/components/sync/sync-header-status"
import { ModeSelect } from "./mode-select"
import { ActSelect } from "./act-select"
import { HeaderChrome } from "./header-chrome"
import { HeaderNav } from "./header-nav"

function AccountPlaceholder() {
  return (
    <Avatar role="img" aria-label="Account">
      <AvatarFallback />
    </Avatar>
  )
}

async function AccountSlot() {
  const user = await getCurrentUser() // request-time read; also the signed-in check
  if (!user) return null
  const { sqlite, db } = openDatabase()
  // interim: the migrated Squad until the header moves under /s/[squadSlug]
  const access = getSquadAccess(db, user.id, LEGACY_SQUAD_SLUG)
  const linkedPuuid = access ? getLinkedPlayer(db, access.squadId, user.id) : null
  const admin = linkedPuuid ? db.select().from(players).where(eq(players.puuid, linkedPuuid)).get() : null
  sqlite.close()
  return <AdminMenu admin={admin ? { riotId: admin.riotId } : null} user={{ name: user.name, email: user.email, avatar: user.image ?? null }} />
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur">
      <div className="mx-auto flex min-h-14 max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-2">
        <Link href="/" className="flex items-baseline gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="font-display text-xl font-bold tracking-wider">FRAGDEX</span>
          <span className="hidden text-xs text-muted-foreground sm:inline">Valorant squad stats</span>
        </Link>
        <HeaderChrome>
          <HeaderNav />
          <ModeSelect />
          <ActSelect />
          <div className="ml-auto"><SyncHeaderChip /></div>
          <Suspense fallback={<AccountPlaceholder />}>
            <AccountSlot />
          </Suspense>
        </HeaderChrome>
      </div>
      <HeaderChrome>
        <SyncHeaderBanner />
        <LiveRefresh squadSlug={LEGACY_SQUAD_SLUG} />
      </HeaderChrome>
    </header>
  )
}
