"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "cn"

const navItems = [
  { href: "/", label: "Home" },
  { href: "/squad", label: "Squad" },
]

export function HeaderNav() {
  const pathname = usePathname()
  return (
    <nav aria-label="Main">
      <ul className="flex items-center gap-1">
        {navItems.map((navItem) => {
          const isCurrent = navItem.href === "/" ? pathname === "/" : pathname.startsWith(navItem.href)
          return (
            <li key={navItem.href}>
              <Link
                href={navItem.href}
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
