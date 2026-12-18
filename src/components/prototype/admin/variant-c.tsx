"use client"

import { useState } from "react"
import { cn } from "cn"
import { AttentionBanner, CreatorControl, Frame, HealthStats, JobsList, KeyPill, PageTitle, Pill, Sample, SectionHeading, SquadChips, UserCell, type Preview } from "./parts"
import type { AdminData } from "./data"

const filters = [
  { key: "all", label: "All" },
  { key: "creators", label: "Creators" },
  { key: "others", label: "Not Creators" },
] as const

/** C: master-detail. A filterable User list on the left; the chosen User's detail (email, Squads, Creator switch) on the right, with Squads and sync health in a rail below it. Sidebar-free on mobile: the list, then the detail. */
export function AdminC({ data, preview }: { data: AdminData; preview: Preview }) {
  const [filter, setFilter] = useState<(typeof filters)[number]["key"]>("all")
  const shown = data.users.filter((user) => filter === "all" || (filter === "creators") === (user.canCreateSquads || user.isOperator))
  const firstCreator = data.users.find((user) => user.canCreateSquads && !user.isOperator)
  const [pickedId, setPickedId] = useState((preview === "confirm" ? firstCreator : data.users[0])?.id)
  const picked = data.users.find((user) => user.id === pickedId) ?? shown[0]
  return (
    <Frame>
      <PageTitle note="Only Creators can create Squads. The Operator is always one.">Admin</PageTitle>
      <div className="mb-4"><AttentionBanner data={data} /></div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
        <section aria-labelledby="users-heading" className="min-w-0">
          <SectionHeading count={shown.length}><span id="users-heading">Users</span></SectionHeading>
          <div role="group" aria-label="Filter Users" className="mb-2 flex gap-1.5">
            {filters.map((filterItem) => (
              <button key={filterItem.key} type="button" aria-pressed={filter === filterItem.key} onClick={() => setFilter(filterItem.key)}
                className={cn("rounded-full border px-3 py-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring", filter === filterItem.key ? "border-primary bg-primary/15 text-foreground" : "border-border text-muted-foreground hover:text-foreground")}>{filterItem.label}</button>
            ))}
          </div>
          <ul className="divide-y divide-border rounded-lg border border-border bg-card">
            {shown.map((user) => (
              <li key={user.id}>
                <button type="button" aria-current={picked?.id === user.id} onClick={() => setPickedId(user.id)}
                  className={cn("flex w-full items-center gap-2 px-3 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring", picked?.id === user.id ? "bg-primary/10" : "hover:bg-muted/40")}>
                  <span className="min-w-0 flex-1"><UserCell user={user} /></span>
                  {(user.canCreateSquads || user.isOperator) && <Pill tone="good">{user.isOperator ? "Operator" : "Creator"}</Pill>}
                </button>
              </li>
            ))}
            {shown.length === 0 && <li className="p-4 text-center text-sm text-muted-foreground">No Users match.</li>}
          </ul>
        </section>
        <div className="min-w-0 space-y-6 lg:sticky lg:top-36">
          {picked && (
            <section aria-labelledby="detail-heading" className="rounded-lg border border-border bg-card p-4">
              <h2 id="detail-heading" className="font-display text-lg font-semibold">{picked.name}{picked.isSample && <Sample />}</h2>
              <p className="text-sm text-muted-foreground">{picked.email} · signed up {picked.joined}</p>
              <dl className="mt-3 grid gap-3 border-t border-border pt-3 text-sm sm:grid-cols-2">
                <div><dt className="mb-1 text-xs uppercase tracking-wide text-muted-foreground">Can create Squads</dt><dd key={picked.id}><CreatorControl user={picked} startConfirm={preview === "confirm"} /></dd></div>
                <div><dt className="mb-1 text-xs uppercase tracking-wide text-muted-foreground">Squads</dt><dd><SquadChips squads={picked.squads} /></dd></div>
              </dl>
            </section>
          )}
          <section aria-labelledby="squads-heading">
            <SectionHeading count={data.squads.length}><span id="squads-heading">Squads</span></SectionHeading>
            <ul className="divide-y divide-border rounded-lg border border-border bg-card text-sm">
              {data.squads.map((squad) => (
                <li key={squad.slug} className="flex items-center gap-3 px-3 py-2">
                  <span className="min-w-0 flex-1"><span className="block truncate font-display font-semibold">{squad.name}{squad.isSample && <Sample />}</span><span className="block truncate text-xs text-muted-foreground">{squad.owner} · {squad.members} Members · {squad.trackedPlayers} players</span></span>
                  <KeyPill status={squad.keyStatus} />
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="sync-heading"><SectionHeading><span id="sync-heading">Sync health</span></SectionHeading><HealthStats data={data} className="mb-2 sm:grid-cols-4" /><JobsList jobs={data.jobs.slice(0, 5)} /></section>
        </div>
      </div>
    </Frame>
  )
}
