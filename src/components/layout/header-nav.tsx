"use client"

import Link from "next/link"
import { Suspense } from "react"
import { usePathname, useSearchParams } from "next/navigation"
import { cn } from "cn"
import { carryParams, squadHref } from "@/lib/act-filter"

type NavItem = { href: string; label: string; isCurrent: boolean }

/** Row 2 links with an underline on the current page; `carriedParams` (mode, act) are appended once resolved. */
function NavLinks({ navItems, carriedParams }: { navItems: NavItem[]; carriedParams?: URLSearchParams }) {
  return (
    <nav aria-label="Main" className="-mb-px flex min-w-0 gap-1">
      {navItems.map((navItem) => (
        <Link
          key={navItem.href}
          href={carriedParams ? carryParams(navItem.href, carriedParams) : navItem.href}
          aria-current={navItem.isCurrent ? "page" : undefined}
          className={cn(
            "flex min-h-11 items-center border-b-2 px-3 text-sm font-medium outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
            navItem.isCurrent ? "border-primary text-primary" : "border-transparent text-muted-foreground"
          )}
        >
          {navItem.label}
        </Link>
      ))}
    </nav>
  )
}

function squadNavItems(squadSlug: string, pathname: string): NavItem[] {
  const homeHref = squadHref(squadSlug)
  return [
    { href: homeHref, label: "Home", isCurrent: pathname === homeHref },
    { href: `${homeHref}/squad`, label: "Squad", isCurrent: pathname.startsWith(`${homeHref}/squad`) },
    { href: `${homeHref}/compare`, label: "Compare", isCurrent: pathname.startsWith(`${homeHref}/compare`) },
  ]
}

function SquadNavWithParams({ squadSlug }: { squadSlug: string }) {
  return <NavLinks navItems={squadNavItems(squadSlug, usePathname())} carriedParams={useSearchParams()} />
}

/** Home, Squad, Compare; the links carry mode/act, the plain links render while the search params resolve. */
export function SquadNav({ squadSlug }: { squadSlug: string }) {
  return (
    <Suspense fallback={<NavLinks navItems={squadNavItems(squadSlug, "")} />}>
      <SquadNavWithParams squadSlug={squadSlug} />
    </Suspense>
  )
}

/** Account and Admin sit outside a Squad: one nav item, no Mode or Act. Nothing on other pages. */
export function OutsideSquadNav() {
  const pathname = usePathname()
  const label = pathname.startsWith("/account") ? "Account" : pathname.startsWith("/admin") ? "Admin" : null
  if (!label) return null
  return (
    <div className="border-t border-border">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <NavLinks navItems={[{ href: pathname, label, isCurrent: true }]} />
      </div>
    </div>
  )
}
