import Link from "next/link"
import { GitCompareArrows, House, SlidersHorizontal, Users } from "lucide-react"
import { cn } from "cn"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { AccountMenu, Brand, Filters, PlayerSearch, SquadSwitcher, SyncPill, UserAvatar, type NavItem } from "./parts"
import type { ShellData } from "./shell-data"

const navIcons = { home: House, squad: Users, compare: GitCompareArrows }

function FiltersPopover({ data, className, side }: { data: ShellData; className?: string; side: "top" | "bottom" }) {
  return (
    <Popover>
      <PopoverTrigger aria-label="Mode and Act filters" className={cn("flex cursor-pointer items-center justify-center gap-1.5 rounded-lg outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-muted", className)}>
        <SlidersHorizontal className="size-5" aria-hidden /><span className="text-[0.6875rem] font-medium md:text-sm">Filters</span>
      </PopoverTrigger>
      <PopoverContent side={side} align="end" className="w-auto max-w-[calc(100vw-1rem)]"><Filters data={data} className="flex-col items-stretch" /></PopoverContent>
    </Popover>
  )
}

/** C: slim single-row top bar with pill nav at md+; below md a minimal top bar plus a fixed bottom tab bar (Home, Squad, Compare, Filters, Me). */
export function ShellC({ data, nav, children }: { data: ShellData; nav: NavItem[]; children: React.ReactNode }) {
  return (
    <>
      <header className="sticky top-7 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-4 sm:gap-3 sm:px-6">
          <Brand className="shrink-0" />
          <SquadSwitcher data={data} triggerClassName="min-w-0 max-w-44 flex-1 sm:flex-none sm:w-52" />
          <nav aria-label="Main" className="ml-2 hidden gap-1 md:flex">
            {nav.map((navItem) => (
              <Link key={navItem.key} href={navItem.href} aria-current={navItem.isCurrent ? "page" : undefined}
                className={cn("flex min-h-9 items-center rounded-full px-4 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring", navItem.isCurrent ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
                {navItem.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <Filters data={data} className="hidden lg:flex" />
            <FiltersPopover data={data} side="bottom" className="hidden min-h-9 px-2.5 md:flex lg:hidden" />
            <PlayerSearch players={data.players} />
            <SyncPill sync={data.sync} className="hidden xl:inline-flex" />
            <AccountMenu data={data} triggerClassName="max-md:hidden" />
          </div>
        </div>
      </header>
      <div className="flex min-w-0 flex-1 flex-col pb-16 md:pb-0">{children}</div>
      <nav aria-label="Main (mobile)" className="fixed inset-x-0 bottom-0 z-30 grid h-16 grid-cols-5 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        {nav.map((navItem) => {
          const Icon = navIcons[navItem.key as keyof typeof navIcons]
          return (
            <Link key={navItem.key} href={navItem.href} aria-current={navItem.isCurrent ? "page" : undefined}
              className={cn("flex flex-col items-center justify-center gap-0.5 text-[0.6875rem] font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring", navItem.isCurrent ? "text-primary" : "text-muted-foreground")}>
              <Icon className="size-5" aria-hidden />{navItem.label}
            </Link>
          )
        })}
        <FiltersPopover data={data} side="top" className="flex-col text-muted-foreground" />
        <AccountMenu data={data} side="top" triggerClassName="flex-col gap-0.5 rounded-lg text-[0.6875rem] font-medium text-muted-foreground ring-0"
          trigger={<><UserAvatar user={data.user} size="sm" /><span>Me</span></>} />
      </nav>
    </>
  )
}
