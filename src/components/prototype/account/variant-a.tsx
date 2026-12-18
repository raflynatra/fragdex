"use client"

import type { AccountData } from "./data"
import { DeleteAccountPanel, EmptySquads, IdentityCard, LeaveControl, LinkedPlayerSelect, RoleBadge, SquadLink, type PreviewState } from "./parts"

/** A: stacked sections in one column, like today but with an identity card up top, a meta line per Squad and a Danger zone that names its blocker. */
export function AccountA({ data, preview }: { data: AccountData; preview: PreviewState }) {
  const firstMemberSquad = data.squads.find((squad) => squad.role === "member")
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6 sm:px-6">
      <h1 className="font-display text-2xl font-semibold uppercase tracking-wider">Account</h1>
      <IdentityCard data={data} />
      <section aria-labelledby="squads-heading">
        <h2 id="squads-heading" className="mb-3 font-display text-lg font-semibold">Your Squads <span className="text-sm font-normal text-muted-foreground">({data.squads.length})</span></h2>
        {data.squads.length === 0 ? <EmptySquads /> : (
          <ul className="space-y-2">
            {data.squads.map((squad) => (
              <li key={squad.slug} className="space-y-3 rounded-lg border border-border bg-card p-4">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <SquadLink squad={squad} className="text-lg" />
                  <RoleBadge role={squad.role} />
                  <span className="text-xs text-muted-foreground sm:ml-auto">{squad.trackedPlayers.length} players · {squad.memberCount} {squad.memberCount === 1 ? "member" : "members"} · joined {squad.joined}</span>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <LinkedPlayerSelect squad={squad} className="[&>select]:max-sm:flex-1" />
                  <LeaveControl squad={squad} start={preview === "leave" && squad === firstMemberSquad} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <DeleteAccountPanel ownedSquadNames={data.ownedSquadNames} start={preview} />
    </div>
  )
}
