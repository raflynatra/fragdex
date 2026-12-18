import Link from "next/link"
import { cn } from "cn"
import { AccountMenu, Brand, Filters, PlayerSearch, SquadSwitcher, SyncPill, type NavItem } from "./parts"
import type { ShellData } from "./shell-data"

/** A: two-tier top bar. Row 1 = brand, Squad switcher, search, sync, avatar; row 2 = primary nav with an underline on the active page, Mode/Act on the right (own row below md; `hideFilters` drops them on account-level pages such as /account). */
export function ShellA({ data, nav, hideFilters = false, children }: { data: ShellData; nav: NavItem[]; hideFilters?: boolean; children: React.ReactNode }) {
  return (
    <>
      <header className="sticky top-7 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-4 sm:gap-3 sm:px-6">
          <Brand className="shrink-0" />
          <SquadSwitcher data={data} triggerClassName="w-40 sm:w-60" />
          <div className="ml-auto flex items-center gap-2">
            <PlayerSearch players={data.players} triggerClassName="lg:w-44 lg:justify-start" />
            <SyncPill sync={data.sync} labelClassName="max-md:sr-only" className="max-md:size-7 max-md:justify-center max-md:px-0 md:max-lg:px-2" />
            <AccountMenu data={data} />
          </div>
        </div>
        <div className="border-t border-border">
          <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 sm:px-6">
            <nav aria-label="Main" className="-mb-px flex min-w-0 gap-1">
              {nav.map((navItem) => (
                <Link key={navItem.key} href={navItem.href} aria-current={navItem.isCurrent ? "page" : undefined}
                  className={cn("flex min-h-11 items-center border-b-2 px-3 text-sm font-medium outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring", navItem.isCurrent ? "border-primary text-primary" : "border-transparent text-muted-foreground")}>
                  {navItem.label}
                </Link>
              ))}
            </nav>
            {!hideFilters && <Filters data={data} className="ml-auto hidden md:flex" />}
          </div>
          {!hideFilters && <div className="border-t border-border px-4 py-2 md:hidden"><Filters data={data} /></div>}
        </div>
      </header>
      {children}
    </>
  )
}
