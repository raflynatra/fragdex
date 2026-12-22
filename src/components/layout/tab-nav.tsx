"use client"

import { useEffect, useRef } from "react"
import Link from "next/link"
import { cn } from "cn"
import { ScrollCue } from "@/components/atoms/scroll-cue"

export type TabNavItem = { key: string; label: string; href: string; count?: number; isFlagged?: boolean }

/** The one tab nav (Profile, Settings, Admin): link tabs, teal underline on the active one. Below md the row scrolls sideways under the shared fade cue, each link is 44px tall, and the active tab is scrolled into view on mount. `isFlagged` adds a red "needs attention" dot. */
export function TabNav({ items, activeKey, ariaLabel }: { items: TabNavItem[]; activeKey: string; ariaLabel: string }) {
  const navRef = useRef<HTMLElement>(null)
  useEffect(() => {
    // Scroll only the ScrollCue row (never the page): keep the active tab visible and 32px clear of the right fade.
    const nav = navRef.current
    const scroller = nav?.parentElement
    const activeTab = nav?.querySelector("[aria-current]")
    if (!scroller || !activeTab) return
    const tabRect = activeTab.getBoundingClientRect()
    const scrollerRect = scroller.getBoundingClientRect()
    if (tabRect.right > scrollerRect.right - 32) scroller.scrollLeft += tabRect.right - (scrollerRect.right - 32)
    else if (tabRect.left < scrollerRect.left) scroller.scrollLeft += tabRect.left - scrollerRect.left
  }, [activeKey])
  return (
    <ScrollCue className="overflow-y-hidden md:mask-none md:pr-0">
      <nav ref={navRef} aria-label={ariaLabel} className="flex w-max gap-1 border-b border-border md:w-auto">
        {items.map((item) => (
          <Link
            key={item.key}
            href={item.href}
            aria-current={item.key === activeKey ? "page" : undefined}
            className={cn(
              "-mb-px inline-flex min-h-11 items-center whitespace-nowrap border-b-2 px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:min-h-9",
              item.key === activeKey ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {item.label}
            {item.count !== undefined && <span className="ml-1.5 font-mono text-xs text-muted-foreground">{item.count}</span>}
            {item.isFlagged && <><span aria-hidden data-testid="tab-attention-dot" className="ml-1.5 size-2 rounded-full bg-destructive" /><span className="sr-only">needs attention</span></>}
          </Link>
        ))}
      </nav>
    </ScrollCue>
  )
}
