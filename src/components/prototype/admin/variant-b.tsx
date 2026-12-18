"use client"

import { useState } from "react"
import { cn } from "cn"
import { AttentionBanner, attentionItems, Frame, HealthStats, JobsList, PageTitle, SquadsTable, UsersTable, type Preview } from "./parts"
import type { AdminData } from "./data"

type TabKey = "users" | "squads" | "health"

/** B: three tabs (Users, Squads, Sync health) with counts; a dot on a tab marks something that needs attention. The attention banner stays above the tabs. */
export function AdminB({ data, preview }: { data: AdminData; preview: Preview }) {
  const [tab, setTab] = useState<TabKey>("users")
  const items = attentionItems(data)
  const tabs: { key: TabKey; label: string; count: number; flag: boolean }[] = [
    { key: "users", label: "Users", count: data.users.length, flag: false },
    { key: "squads", label: "Squads", count: data.squads.length, flag: data.squads.some((squad) => squad.keyStatus === "invalid" || squad.keyStatus === "none") },
    { key: "health", label: "Sync health", count: data.jobs.length, flag: data.health.failed24h > 0 },
  ]
  return (
    <Frame>
      <PageTitle note="Only Creators can create Squads. The Operator is always one.">Admin</PageTitle>
      {items.length > 0 && <div className="mb-4"><AttentionBanner data={data} /></div>}
      <div role="tablist" aria-label="Admin sections" className="mb-4 flex gap-1 border-b border-border">
        {tabs.map((tabItem) => (
          <button key={tabItem.key} type="button" role="tab" id={`tab-${tabItem.key}`} aria-selected={tab === tabItem.key} aria-controls="admin-panel" onClick={() => setTab(tabItem.key)}
            className={cn("-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring", tab === tabItem.key ? "border-primary font-semibold text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {tabItem.label}<span className="text-xs text-muted-foreground">{tabItem.count}</span>
            {tabItem.flag && <span className="size-2 rounded-full bg-destructive" role="img" aria-label="needs attention" />}
          </button>
        ))}
      </div>
      <div id="admin-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === "users" && <UsersTable users={data.users} confirmFirst={preview === "confirm"} />}
        {tab === "squads" && <SquadsTable squads={data.squads} />}
        {tab === "health" && <div className="grid gap-3 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start"><HealthStats data={data} /><JobsList jobs={data.jobs} /></div>}
      </div>
    </Frame>
  )
}
