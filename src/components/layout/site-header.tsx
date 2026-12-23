import { Suspense } from "react"
import Link from "next/link"
import { asc, eq, inArray } from "drizzle-orm"
import { cn } from "cn"
import { getCurrentUser, isOperatorUser } from "@/lib/session"
import { requireSquadAccess } from "@/lib/squad-access"
import { profileHref } from "@/lib/act-filter"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { resolveAgentIcons } from "@/components/squad/holder-icon"
import { getMainAgentIds } from "@/content/cache"
import { openDatabase } from "@/db/connection"
import { getPlayerCardUrls } from "@/db/player-cards"
import { players } from "@/db/schema"
import { canCreateSquads, getLinkedPlayer, getSquadTrackedPuuids, getUser, listUserSquads } from "@/db/squads"
import { readAuthEnv } from "@/lib/auth-env"
import { AdminMenu, type SquadAccess } from "./admin-menu"
import { LiveRefresh } from "@/components/sync/live-refresh"
import { SyncHeaderBanner, SyncHeaderChip } from "@/components/sync/sync-header-status"
import { ModeSelect } from "./mode-select"
import { ActSelect } from "./act-select"
import { OutsideSquadNav, SquadNav } from "./header-nav"
import { PlayerSearch } from "./player-search"
import { SquadSwitcher } from "./squad-switcher"

type SquadParams = Promise<{ squadSlug: string }>

const rowClassName = "mx-auto flex max-w-7xl items-center gap-2 px-4 sm:gap-3 sm:px-6"

function Brand() {
  return (
    <Link href="/" className="flex shrink-0 items-center rounded-md font-display max-md:min-h-11 text-xl font-bold tracking-wider outline-none focus-visible:ring-2 focus-visible:ring-ring">
      FRAGDEX
    </Link>
  )
}

function AccountPlaceholder() {
  return (
    <Avatar role="img" aria-label="Account">
      <AvatarFallback />
    </Avatar>
  )
}

/** What the menus offer: Create a Squad for Creators, the User's Squads with roles. Fresh row: the Creator flag changes under a live session. */
function readSquadAccess(userId: string): SquadAccess {
  const { sqlite, db } = openDatabase()
  try {
    const userRow = getUser(db, userId)
    return { isCreator: userRow !== null && canCreateSquads(userRow, readAuthEnv().OPERATOR_EMAIL), squads: listUserSquads(db, userId).map((userSquad) => ({ slug: userSquad.slug, name: userSquad.name, role: userSquad.role })) }
  } finally {
    sqlite.close()
  }
}

/** Squad switcher and account menu outside a Squad (Account, Admin, the Squad picker); signed out shows the brand only. Row 2 is the single nav item, no Mode or Act. */
async function PlainChrome() {
  const user = await getCurrentUser() // request-time read; also the signed-in check
  if (!user) return <div className={cn(rowClassName, "h-14")}><Brand /></div>
  const squadAccess = readSquadAccess(user.id)
  return (
    <>
      <div className={cn(rowClassName, "h-14")}>
        <Brand />
        {squadAccess.squads.length > 0 && <SquadSwitcher squads={squadAccess.squads} currentSlug={null} isCreator={squadAccess.isCreator} />}
        <div className="ml-auto"><AdminMenu admin={null} squadSlug={null} user={{ name: user.name, email: user.email, avatar: user.image ?? null }} isOperator={isOperatorUser(user)} squadAccess={squadAccess} /></div>
      </div>
      <OutsideSquadNav />
    </>
  )
}

/** Shell A for one Squad. Row 1: brand, Squad switcher, player search, sync chip, avatar menu. Row 2: nav, then Mode and Act (their own row below md). */
async function SquadChrome({ squadParams }: { squadParams: SquadParams }) {
  const { squadSlug } = await squadParams
  const { user, squadId, role } = await requireSquadAccess(squadSlug) // not-found for non-members
  const { sqlite, db } = openDatabase()
  const linkedPuuid = getLinkedPlayer(db, squadId, user.id)
  const linkedPlayer = linkedPuuid ? db.select().from(players).where(eq(players.puuid, linkedPuuid)).get() : null
  const trackedPuuids = getSquadTrackedPuuids(db, squadId)
  const cardUrls = getPlayerCardUrls(db, trackedPuuids)
  const cardlessPuuids = trackedPuuids.filter((puuid) => !cardUrls.has(puuid))
  const mainAgentIds = cardlessPuuids.length ? getMainAgentIds(db, "all", "competitive", cardlessPuuids) : new Map<string, string>() // counts Matches, and this runs on every page: skip it once everyone has a card
  const agentIcons = resolveAgentIcons(db, mainAgentIds.values())
  const trackedPlayers = trackedPuuids.length
    ? db.select({ puuid: players.puuid, riotId: players.riotId }).from(players).where(inArray(players.puuid, trackedPuuids)).orderBy(asc(players.riotId)).all().map((player) => ({
        riotId: player.riotId,
        href: profileHref(squadSlug, player.riotId),
        pictureUrl: cardUrls.get(player.puuid) ?? agentIcons[mainAgentIds.get(player.puuid) ?? ""]?.iconUrl ?? null,
      }))
    : []
  sqlite.close()
  const squadAccess = readSquadAccess(user.id)
  return (
    <>
      <div className={cn(rowClassName, "h-14")}>
        <Brand />
        <SquadSwitcher squads={squadAccess.squads} currentSlug={squadSlug} isCreator={squadAccess.isCreator} />
        <div className="ml-auto flex items-center gap-2">
          <PlayerSearch trackedPlayers={trackedPlayers} />
          <SyncHeaderChip squadSlug={squadSlug} />
          <AdminMenu admin={linkedPlayer ? { riotId: linkedPlayer.riotId } : null} squadSlug={squadSlug} isOwner={role === "owner"} user={{ name: user.name, email: user.email, avatar: user.image ?? null }} isOperator={isOperatorUser(user)} squadAccess={squadAccess} />
        </div>
      </div>
      <div className="border-t border-border">
        <div className={cn(rowClassName, "flex-wrap gap-x-4 gap-y-0")}>
          <SquadNav squadSlug={squadSlug} />
          <div className="flex items-center gap-4 text-xs text-muted-foreground max-md:w-full max-md:border-t max-md:border-border max-md:py-2 md:ml-auto">
            <div className="flex items-center gap-1.5"><span>Mode</span><ModeSelect /></div>
            <div className="flex items-center gap-1.5"><span>Act</span><ActSelect /></div>
          </div>
        </div>
      </div>
      <LiveRefresh squadSlug={squadSlug} />
    </>
  )
}

/** Shell A: brand and account menu everywhere; pass `squadParams` (a Squad layout's `params`) for the Squad chrome and the sync banner. */
export function SiteHeader({ squadParams }: { squadParams?: SquadParams }) {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
      <Suspense fallback={<div className={cn(rowClassName, "h-14")}><Brand /><div className="ml-auto"><AccountPlaceholder /></div></div>}>
        {squadParams ? <SquadChrome squadParams={squadParams} /> : <PlainChrome />}
      </Suspense>
      {squadParams && <SyncHeaderBanner squadParams={squadParams} />}
    </header>
  )
}
