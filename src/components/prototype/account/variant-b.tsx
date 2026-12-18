"use client"

import { PriorityTable, NoToggle, type Column } from "./table"
import type { AccountData, AccountSquadRow } from "./data"
import { DeleteAccountPanel, EmptySquads, IdentityCard, LeaveControl, LinkedPlayerSelect, RoleBadge, SquadLink, type PreviewState } from "./parts"

/** B: Your Squads as one table (pattern B: 2-4 priority columns plus expand below lg, every column from lg) with the controls in the rows; identity and Delete account in a side panel that sticks from lg. */
export function AccountB({ data, preview }: { data: AccountData; preview: PreviewState }) {
  const firstMemberSquad = data.squads.find((squad) => squad.role === "member")
  const columns: Column<AccountSquadRow>[] = [
    { key: "squad", label: "Squad", priority: 1, cell: (squad) => <SquadLink squad={squad} className="block truncate" /> },
    { key: "linked", label: "Linked Player", priority: 1, width: "w-36 sm:w-44", cell: (squad) => <NoToggle className="block"><LinkedPlayerSelect squad={squad} showLabel={false} /></NoToggle> },
    { key: "role", label: "Role", priority: 2, width: "w-20", cell: (squad) => <RoleBadge role={squad.role} /> },
    { key: "players", label: "Players", priority: 3, width: "w-16", cell: (squad) => squad.trackedPlayers.length },
    { key: "joined", label: "Joined", priority: 3, width: "w-28", cell: (squad) => squad.joined },
    { key: "leave", label: "Leave", priority: 2, width: "w-52", cell: (squad) => <NoToggle className="block"><LeaveControl squad={squad} compact start={preview === "leave" && squad === firstMemberSquad} /></NoToggle> },
  ]
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
      <h1 className="mb-4 font-display text-2xl font-semibold uppercase tracking-wider">Account</h1>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <section aria-labelledby="squads-heading" className="min-w-0">
          <h2 id="squads-heading" className="mb-3 font-display text-lg font-semibold">Your Squads <span className="text-sm font-normal text-muted-foreground">({data.squads.length})</span></h2>
          {data.squads.length === 0 ? <EmptySquads /> : <PriorityTable label="Your Squads" columns={columns} rows={data.squads} rowKey={(squad) => squad.slug} />}
          <p className="mt-2 text-xs text-muted-foreground">Linked Player saves as soon as you pick one. Owners can&apos;t leave a Squad until ownership is transferred.</p>
        </section>
        <aside className="space-y-4 lg:sticky lg:top-36">
          <IdentityCard data={data} />
          <DeleteAccountPanel ownedSquadNames={data.ownedSquadNames} start={preview} />
        </aside>
      </div>
    </div>
  )
}
