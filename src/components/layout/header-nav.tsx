"use client"

import Link from "next/link"
import { Suspense } from "react"
import { usePathname, useSearchParams } from "next/navigation"
import { cn } from "cn"
import { carryParams, squadHref } from "@/lib/act-filter"

function HeaderNavLinks({ squadSlug, carriedParams }: { squadSlug: string; carriedParams?: URLSearchParams }) {
  const pathname = usePathname()
  const homeHref = squadHref(squadSlug)
  const navItems = [
    { href: homeHref, label: "Home" },
    { href: `${homeHref}/squad`, label: "Squad" },
  ]
  return (
    <nav aria-label="Main">
      <ul className="flex items-center gap-1">
        {navItems.map((navItem) => {
          const isCurrent = navItem.href === homeHref ? pathname === homeHref : pathname.startsWith(navItem.href)
          return (
            <li key={navItem.href}>
              <Link
                href={carriedParams ? carryParams(navItem.href, carriedParams) : navItem.href}
                aria-current={isCurrent ? "page" : undefined}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm font-medium outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                  isCurrent ? "text-primary" : "text-muted-foreground"
                )}
              >
                {navItem.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

function HeaderNavWithParams({ squadSlug }: { squadSlug: string }) {
  return <HeaderNavLinks squadSlug={squadSlug} carriedParams={useSearchParams()} />
}

/** Nav links carry mode/act; the plain links render while the search params resolve. */
export function HeaderNav({ squadSlug }: { squadSlug: string }) {
  return (
    <Suspense fallback={<HeaderNavLinks squadSlug={squadSlug} />}>
      <HeaderNavWithParams squadSlug={squadSlug} />
    </Suspense>
  )
}
