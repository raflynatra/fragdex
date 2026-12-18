import Link from "next/link"
import { GitCompareArrows, House, Settings, Users } from "lucide-react"
import { cn } from "cn"
import { AccountMenu, Brand, Filters, PlayerSearch, RoleBadge, SquadSwitcher, SyncPill, UserAvatar, type NavItem } from "./parts"
import { MobileDrawer } from "./variant-b-drawer"
import type { ShellData } from "./shell-data"

const navIcons = { home: House, squad: Users, compare: GitCompareArrows }

/** Sidebar content: Squad switcher, primary nav (+ Settings for an Owner), account at the bottom. `isRail` = icon-only (md); the drawer and lg show it in full. */
function SidebarContent({ data, nav, isRail }: { data: ShellData; nav: NavItem[]; isRail?: boolean }) {
  const label = (text: string) => <span className={cn(isRail && "sr-only")}>{text}</span>
  const itemClassName = (isCurrent: boolean) => cn("flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring", isRail && "justify-center px-0", isCurrent ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground")
  return (
    <>
      <div className={cn("flex flex-col gap-3 p-3", isRail && "items-center")}>
        <Brand className={cn("px-1", isRail && "text-base")} />
        {isRail ? (
          <SquadSwitcher data={data} triggerClassName="size-11 justify-center px-0" />
        ) : (
          <div className="flex flex-col gap-1.5">
            <span className="px-1 text-xs text-muted-foreground">Squad</span>
            <SquadSwitcher data={data} />
            <div className="px-1"><RoleBadge role={data.squad.role} /></div>
          </div>
        )}
      </div>
      <nav aria-label="Main" className="flex flex-col gap-1 px-3">
        {nav.map((navItem) => {
          const Icon = navIcons[navItem.key as keyof typeof navIcons]
          return (
            <Link key={navItem.key} href={navItem.href} aria-current={navItem.isCurrent ? "page" : undefined} className={itemClassName(navItem.isCurrent)}>
              <Icon className="size-4 shrink-0" aria-hidden />{label(navItem.label)}
            </Link>
          )
        })}
        {data.squad.role === "owner" && (
          <Link href={`/s/${data.squad.slug}/settings`} className={cn(itemClassName(false), "mt-2 border-t border-border pt-2")}>
            <Settings className="size-4 shrink-0" aria-hidden />{label("Squad settings")}
          </Link>
        )}
      </nav>
      <div className={cn("mt-auto flex border-t border-border p-3", isRail && "justify-center")}>
        {isRail ? (
          <AccountMenu data={data} side="right" align="end" />
        ) : (
          <AccountMenu data={data} side="top" align="start" triggerClassName="w-full justify-start gap-3 rounded-lg px-2 ring-0 hover:bg-muted"
            trigger={<><UserAvatar user={data.user} /><span className="min-w-0 flex-1 truncate text-left text-sm font-medium">{data.user.name}</span></>} />
        )}
      </div>
    </>
  )
}

/** B: left sidebar (full at lg, icon rail at md, drawer below md). The content toolbar carries search, Mode/Act and sync. */
export function ShellB({ data, nav, children }: { data: ShellData; nav: NavItem[]; children: React.ReactNode }) {
  const currentLabel = nav.find((navItem) => navItem.isCurrent)?.label
  return (
    <div className="flex min-w-0 flex-1 flex-col md:flex-row">
      <aside className="sticky top-7 hidden h-[calc(100dvh-1.75rem)] w-16 shrink-0 flex-col border-r border-border bg-card/40 md:flex lg:w-60">
        <div className="flex h-full flex-col lg:hidden"><SidebarContent data={data} nav={nav} isRail /></div>
        <div className="hidden h-full flex-col lg:flex"><SidebarContent data={data} nav={nav} /></div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-7 z-30 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-background px-4 py-2 sm:px-6">
          <div className="flex items-center gap-2 md:hidden">
            <MobileDrawer><SidebarContent data={data} nav={nav} /></MobileDrawer>
            <Brand />
          </div>
          <span className="hidden font-display text-lg font-semibold md:inline">{currentLabel}</span>
          <div className="ml-auto flex items-center gap-2 md:order-last">
            <PlayerSearch players={data.players} />
            <SyncPill sync={data.sync} labelClassName="max-sm:sr-only" className="max-sm:size-7 max-sm:justify-center max-sm:px-0" />
          </div>
          <Filters data={data} className="max-md:basis-full md:ml-auto" />
        </header>
        {children}
      </div>
    </div>
  )
}
