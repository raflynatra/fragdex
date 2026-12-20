import Link from "next/link"
import { cn } from "cn"
import { ScrollCue } from "@/components/atoms/scroll-cue"
import { PROFILE_TABS, type ProfileTab } from "@/lib/profile"

const TAB_LABELS: Record<ProfileTab, string> = {
  overview: "Overview", matches: "Matches", agents: "Agents", maps: "Maps", weapons: "Weapons", teammates: "Teammates",
}

/** Tabs are URL segments; Overview has no count. `baseHref` is `/s/squad/p/name-tag`, `query` the carried Mode/Act suffix ("" or "?act=..."). Below md the row scrolls sideways under the shared fade cue and each link is 44px tall. */
export function ProfileTabs({ baseHref, query, activeTab, counts }: {
  baseHref: string
  query: string
  activeTab: ProfileTab
  counts: Partial<Record<ProfileTab, number>>
}) {
  return (
    <ScrollCue className="overflow-y-hidden md:mask-none md:pr-0">
      <nav aria-label="Profile sections" className="flex gap-1 border-b border-border">
        {PROFILE_TABS.map((tab) => (
          <Link
            key={tab}
            href={`${baseHref}/${tab}${query}`}
            aria-current={tab === activeTab ? "page" : undefined}
            className={cn(
              "-mb-px inline-flex min-h-11 items-center whitespace-nowrap border-b-2 px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:min-h-9",
              tab === activeTab ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {TAB_LABELS[tab]}
            {counts[tab] !== undefined && <span className="ml-1.5 font-mono text-xs text-muted-foreground">{counts[tab]}</span>}
          </Link>
        ))}
      </nav>
    </ScrollCue>
  )
}
