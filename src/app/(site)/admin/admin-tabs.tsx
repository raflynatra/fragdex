"use client"

import { useState, type ReactNode } from "react"
import { cn } from "cn"

export type AdminTab = { key: string; label: string; count: number; isFlagged?: boolean; content: ReactNode }

/** Tabs with a count each; the panels are server-rendered and passed in, this only picks which one shows. Arrow, Home and End keys move between tabs. */
export function AdminTabs({ tabs }: { tabs: AdminTab[] }) {
  const [shownTabKey, setShownTabKey] = useState(tabs[0].key)
  const shownTab = tabs.find((tab) => tab.key === shownTabKey) ?? tabs[0]
  const moveFocus = (event: React.KeyboardEvent, tabIndex: number) => {
    const nextTabIndex = { ArrowRight: (tabIndex + 1) % tabs.length, ArrowLeft: (tabIndex - 1 + tabs.length) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key]
    if (nextTabIndex === undefined) return
    event.preventDefault()
    const nextTab = tabs[nextTabIndex]
    setShownTabKey(nextTab.key)
    document.getElementById(`admin-tab-${nextTab.key}`)?.focus()
  }
  return (
    <>
      <div role="tablist" aria-label="Admin sections" className="mb-4 flex gap-1 border-b border-border">
        {tabs.map((tab, tabIndex) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            id={`admin-tab-${tab.key}`}
            aria-selected={tab.key === shownTab.key}
            aria-controls="admin-panel"
            tabIndex={tab.key === shownTab.key ? 0 : -1}
            onClick={() => setShownTabKey(tab.key)}
            onKeyDown={(event) => moveFocus(event, tabIndex)}
            className={cn(
              "-mb-px inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:min-h-9",
              tab.key === shownTab.key ? "border-primary font-semibold text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
            <span className="text-xs font-normal text-muted-foreground">{tab.count}</span>
            {tab.isFlagged && <><span aria-hidden data-testid="tab-attention-dot" className="size-2 rounded-full bg-destructive" /><span className="sr-only">needs attention</span></>}
          </button>
        ))}
      </div>
      <div id="admin-panel" role="tabpanel" tabIndex={0} className="outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-labelledby={`admin-tab-${shownTab.key}`}>{shownTab.content}</div>
    </>
  )
}
