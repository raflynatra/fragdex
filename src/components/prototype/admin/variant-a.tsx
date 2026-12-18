"use client"

import { AttentionBanner, countOf, Frame, HealthStats, JobsList, PageTitle, SectionHeading, SquadsTable, Stat, UsersTable, type Preview } from "./parts"
import type { AdminData } from "./data"

/** A: one scrolling page. Summary strip, an attention banner, then Users, Squads and sync health stacked; the Operator reads top to bottom. */
export function AdminA({ data, preview }: { data: AdminData; preview: Preview }) {
  const { creators, badKeys } = countOf(data)
  return (
    <Frame>
      <PageTitle note="Only Creators can create Squads. The Operator is always one.">Admin</PageTitle>
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Users" value={data.users.length} />
        <Stat label="Creators" value={creators} note="incl. the Operator" />
        <Stat label="Squads" value={data.squads.length} />
        <Stat label="Keys to fix" value={badKeys} tone={badKeys > 0 ? "bad" : undefined} note="invalid or missing" />
      </div>
      <div className="mb-6"><AttentionBanner data={data} /></div>
      <section aria-labelledby="users-heading" className="mb-8"><SectionHeading count={data.users.length}><span id="users-heading">Users</span></SectionHeading><UsersTable users={data.users} confirmFirst={preview === "confirm"} /></section>
      <section aria-labelledby="squads-heading" className="mb-8"><SectionHeading count={data.squads.length}><span id="squads-heading">Squads</span></SectionHeading><SquadsTable squads={data.squads} /></section>
      <section aria-labelledby="sync-heading">
        <SectionHeading><span id="sync-heading">Sync health</span></SectionHeading>
        <div className="grid gap-3 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start"><HealthStats data={data} /><JobsList jobs={data.jobs} /></div>
      </section>
    </Frame>
  )
}
