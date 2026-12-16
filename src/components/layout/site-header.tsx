import { Suspense } from "react"
import Link from "next/link"
import { getCurrentUser } from "@/lib/session"
import { and, eq } from "drizzle-orm"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { resolveAgentIcons } from "@/components/squad/holder-icon"
import { getMainAgentIds } from "@/content/cache"
import { openDatabase } from "@/db/connection"
import { players } from "@/db/schema"
import { AdminMenu } from "./admin-menu"
import { LiveRefresh } from "@/components/sync/live-refresh"
import { SyncHeaderBanner, SyncHeaderChip } from "@/components/sync/sync-header-status"
import { ModeSelect } from "./mode-select"
import { ActSelect } from "./act-select"
import { HeaderNav } from "./header-nav"

function AdminPlaceholder() {
  return (
    <Avatar role="img" aria-label="Admin">
      <AvatarFallback>A</AvatarFallback>
    </Avatar>
  )
}

async function AdminSlot() {
  const user = await getCurrentUser() // request-time read; also the signed-in check
  if (!user) return null
  const { sqlite, db } = openDatabase()
  const admin = db.select().from(players).where(and(eq(players.status, "active"), eq(players.isAdmin, true))).get()
  const mainAgentId = admin ? getMainAgentIds(db).get(admin.puuid) : undefined
  const agent = mainAgentId ? resolveAgentIcons(db, [mainAgentId])[mainAgentId] ?? null : null
  sqlite.close()
  return <AdminMenu admin={admin ? { riotId: admin.riotId, agent } : null} user={{ name: user.name, email: user.email, avatar: user.image ?? null }} />
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur">
      <div className="mx-auto flex min-h-14 max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-2">
        <Link href="/" className="flex items-baseline gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="font-display text-xl font-bold tracking-wider">FRAGDEX</span>
          <span className="hidden text-xs text-muted-foreground sm:inline">Valorant squad stats</span>
        </Link>
        <HeaderNav />
        <ModeSelect />
        <ActSelect />
        <div className="ml-auto"><SyncHeaderChip /></div>
        <Suspense fallback={<AdminPlaceholder />}>
          <AdminSlot />
        </Suspense>
      </div>
      <SyncHeaderBanner />
      <LiveRefresh />
    </header>
  )
}
