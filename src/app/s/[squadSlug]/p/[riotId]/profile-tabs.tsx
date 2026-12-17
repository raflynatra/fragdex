import Link from "next/link"
import { cn } from "cn"
import { PROFILE_TABS, type ProfileTab } from "@/lib/profile"

const TAB_LABELS: Record<ProfileTab, string> = {
  overview: "Overview", matches: "Matches", agents: "Agents", maps: "Maps", weapons: "Weapons", teammates: "Teammates",
}

/** Tabs are URL segments; Overview has no count. `baseHref` is `/s/squad/p/name-tag`, `query` the carried Mode/Act suffix ("" or "?act=..."). */
export function ProfileTabs({ baseHref, query, activeTab, counts }: {
  baseHref: string
  query: string
  activeTab: ProfileTab
  counts: Partial<Record<ProfileTab, number>>
}) {
  return (
    <nav aria-label="Profile sections" className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border">
      {PROFILE_TABS.map((tab) => (
        <Link
          key={tab}
          href={`${baseHref}/${tab}${query}`}
          aria-current={tab === activeTab ? "page" : undefined}
          className={cn(
            "-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
            tab === activeTab ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          {TAB_LABELS[tab]}
          {counts[tab] !== undefined && <span className="ml-1.5 font-mono text-xs text-muted-foreground">{counts[tab]}</span>}
        </Link>
      ))}
    </nav>
  )
}
