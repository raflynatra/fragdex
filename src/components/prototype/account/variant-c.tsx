"use client"

import { useState } from "react"
import { cn } from "cn"
import { DeleteAccountPanel, EmptySquads, IdentityCard, LeaveControl, LinkedPlayerRadios, RoleBadge, SquadLink, type PreviewState } from "./parts"
import type { AccountData } from "./data"

/** C: master-detail. Pick a Squad (list from lg, chips below), then set who you are there with radio tiles and leave it. Identity on top, Delete account at the bottom. */
export function AccountC({ data, preview }: { data: AccountData; preview: PreviewState }) {
  const firstMemberSquad = data.squads.find((squad) => squad.role === "member")
  const [selectedSlug, setSelectedSlug] = useState((preview === "leave" ? firstMemberSquad : data.squads[0])?.slug)
  const selected = data.squads.find((squad) => squad.slug === selectedSlug)
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-semibold uppercase tracking-wider">Account</h1>
      </div>
      <IdentityCard data={data} />
      <section aria-labelledby="squads-heading">
        <h2 id="squads-heading" className="mb-3 font-display text-lg font-semibold">Your Squads <span className="text-sm font-normal text-muted-foreground">({data.squads.length})</span></h2>
        {data.squads.length === 0 || !selected ? <EmptySquads /> : (
          <div className="grid gap-4 md:grid-cols-[14rem_minmax(0,1fr)]">
            <div role="tablist" aria-label="Your Squads" aria-orientation="vertical" className="flex gap-2 overflow-x-auto pb-1 md:flex-col md:overflow-visible md:pb-0">
              {data.squads.map((squad) => (
                <button key={squad.slug} type="button" role="tab" id={`tab-${squad.slug}`} aria-selected={squad.slug === selected.slug} aria-controls="squad-panel" onClick={() => setSelectedSlug(squad.slug)}
                  className={cn("flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-3 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring", squad.slug === selected.slug ? "border-primary bg-primary/10" : "border-border bg-card hover:bg-muted")}>
                  <span className="min-w-0 flex-1 truncate font-display font-semibold">{squad.name}</span>
                  <RoleBadge role={squad.role} />
                </button>
              ))}
            </div>
            <div key={selected.slug} role="tabpanel" id="squad-panel" aria-labelledby={`tab-${selected.slug}`} className="space-y-4 rounded-lg border border-border bg-card p-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <SquadLink squad={selected} className="text-xl" />
                <RoleBadge role={selected.role} />
              </div>
              <dl className="grid grid-cols-3 gap-3 text-sm">
                {[["Players", selected.trackedPlayers.length], ["Members", selected.memberCount], ["Joined", selected.joined]].map(([label, value]) => (
                  <div key={label} className="rounded-md bg-muted/40 px-3 py-2"><dt className="text-xs uppercase tracking-wide text-muted-foreground">{label}</dt><dd className="font-medium tabular-nums">{value}</dd></div>
                ))}
              </dl>
              <LinkedPlayerRadios squad={selected} />
              <div className="border-t border-border pt-3"><LeaveControl squad={selected} start={preview === "leave" && selected === firstMemberSquad} /></div>
            </div>
          </div>
        )}
      </section>
      <DeleteAccountPanel ownedSquadNames={data.ownedSquadNames} start={preview} />
    </div>
  )
}
