import { Suspense } from "react"
import Link from "next/link"
import { eq } from "drizzle-orm"
import { getCurrentUser, isOperatorUser } from "@/lib/session"
import { requireSquadAccess } from "@/lib/squad-access"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { openDatabase } from "@/db/connection"
import { players } from "@/db/schema"
import { getLinkedPlayer } from "@/db/squads"
import { AdminMenu } from "./admin-menu"
import { LiveRefresh } from "@/components/sync/live-refresh"
import { SyncHeaderBanner, SyncHeaderChip } from "@/components/sync/sync-header-status"
import { ModeSelect } from "./mode-select"
import { ActSelect } from "./act-select"
import { HeaderNav } from "./header-nav"

type SquadParams = Promise<{ squadSlug: string }>

function AccountPlaceholder() {
  return (
    <Avatar role="img" aria-label="Account">
      <AvatarFallback />
    </Avatar>
  )
}

/** Account menu outside a Squad (sign-in, the Squad picker): nothing when signed out. */
async function PlainAccountSlot() {
  const user = await getCurrentUser() // request-time read; also the signed-in check
  if (!user) return null
  return <AdminMenu admin={null} squadSlug={null} user={{ name: user.name, email: user.email, avatar: user.image ?? null }} isOperator={isOperatorUser(user)} />
}

/** Squad name, nav, Mode/Act selects, Sync chip, live refresh and the account menu for one Squad. */
async function SquadChrome({ squadParams }: { squadParams: SquadParams }) {
  const { squadSlug } = await squadParams
  const { user, squadId, name } = await requireSquadAccess(squadSlug) // not-found for non-members
  const { sqlite, db } = openDatabase()
  const linkedPuuid = getLinkedPlayer(db, squadId, user.id)
  const linkedPlayer = linkedPuuid ? db.select().from(players).where(eq(players.puuid, linkedPuuid)).get() : null
  sqlite.close()
  return (
    <>
      <span className="font-display text-sm font-semibold uppercase tracking-wider text-muted-foreground" title="Squad">{name}</span>
      <HeaderNav squadSlug={squadSlug} />
      <ModeSelect />
      <ActSelect />
      <div className="ml-auto"><SyncHeaderChip squadSlug={squadSlug} /></div>
      <AdminMenu admin={linkedPlayer ? { riotId: linkedPlayer.riotId } : null} squadSlug={squadSlug} user={{ name: user.name, email: user.email, avatar: user.image ?? null }} isOperator={isOperatorUser(user)} />
      <LiveRefresh squadSlug={squadSlug} />
    </>
  )
}

/** Brand and account menu; pass `squadParams` (a Squad layout's `params`) to add the Squad chrome and the sync banner. */
export function SiteHeader({ squadParams }: { squadParams?: SquadParams }) {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur">
      <div className="mx-auto flex min-h-14 max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-2">
        <Link href="/" className="flex items-baseline gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="font-display text-xl font-bold tracking-wider">FRAGDEX</span>
          <span className="hidden text-xs text-muted-foreground sm:inline">Valorant squad stats</span>
        </Link>
        <Suspense fallback={<div className="ml-auto"><AccountPlaceholder /></div>}>
          {squadParams ? <SquadChrome squadParams={squadParams} /> : <div className="ml-auto"><PlainAccountSlot /></div>}
        </Suspense>
      </div>
      {squadParams && <SyncHeaderBanner />}
    </header>
  )
}
