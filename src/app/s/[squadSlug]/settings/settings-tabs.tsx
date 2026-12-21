import Link from "next/link"
import { cn } from "cn"
import { ScrollCue } from "@/components/atoms/scroll-cue"
import { ScrollActiveTabIntoView } from "./scroll-active-tab"

export const SETTINGS_TABS = [
  { key: "players", label: "Tracked Players" },
  { key: "members", label: "Members" },
  { key: "api-key", label: "API Key" },
  { key: "squad", label: "Squad" },
] as const
export type SettingsTab = (typeof SETTINGS_TABS)[number]["key"]

export const parseSettingsTab = (rawTab: string | string[] | undefined): SettingsTab => SETTINGS_TABS.find((tab) => tab.key === rawTab)?.key ?? "players"

/** Tabs are `?tab=` links, so the active section is the only one rendered. Same look as the Profile tabs; below md the row scrolls under the shared fade cue. */
export function SettingsTabs({ baseHref, carriedQuery, activeTab }: { baseHref: string; carriedQuery: string; activeTab: SettingsTab }) {
  return (
    <ScrollCue className="overflow-y-hidden md:mask-none md:pr-0">
      <nav aria-label="Settings sections" className="flex gap-1 border-b border-border">
        <ScrollActiveTabIntoView />
        {SETTINGS_TABS.map((tab) => (
          <Link
            key={tab.key}
            href={`${baseHref}?${carriedQuery ? `${carriedQuery}&` : ""}tab=${tab.key}`}
            aria-current={tab.key === activeTab ? "page" : undefined}
            className={cn(
              "-mb-px inline-flex min-h-11 items-center whitespace-nowrap border-b-2 px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:min-h-9",
              tab.key === activeTab ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
    </ScrollCue>
  )
}
