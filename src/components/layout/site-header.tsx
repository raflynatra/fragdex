import { Suspense } from "react"
import Link from "next/link"
import { PrototypeAdminTrigger } from "@/components/prototype/prototype-admin-trigger"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { LiveRefresh } from "@/components/sync/live-refresh"
import { SyncHeaderBanner, SyncHeaderChip } from "@/components/sync/sync-header-status"
import { ModeSelect } from "./mode-select"
import { ActSelect } from "./act-select"
import { HeaderNav } from "./header-nav"

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-6">
        <Link href="/" className="flex items-baseline gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="font-display text-xl font-bold tracking-wider">FRAGDEX</span>
          <span className="hidden text-xs text-muted-foreground sm:inline">Valorant squad stats</span>
        </Link>
        <HeaderNav />
        <ModeSelect />
        <ActSelect />
        <div className="ml-auto"><SyncHeaderChip /></div>
        <Suspense fallback={null}>
          <PrototypeAdminTrigger>
            <Avatar role="img" aria-label="Admin">
              <AvatarFallback>A</AvatarFallback>
            </Avatar>
          </PrototypeAdminTrigger>
        </Suspense>
      </div>
      <SyncHeaderBanner />
      <LiveRefresh />
    </header>
  )
}
