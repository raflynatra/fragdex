"use client"

import { useState } from "react"
import { cn } from "cn"
import { RolePill } from "@/components/atoms/pills"
import { ScrollCue } from "@/components/atoms/scroll-cue"
import type { AccountSquad } from "@/db/account"
import { SquadDetail } from "./squad-detail"

/** Winner C: pick a Squad (a list from md, a chip row under the shared cue below it), manage your place in it on the other side. */
export function SquadsMasterDetail({ squads }: { squads: AccountSquad[] }) {
  const [selectedSquadId, setSelectedSquadId] = useState(squads[0]?.squadId)
  const selectedSquad = squads.find((squad) => squad.squadId === selectedSquadId) ?? squads[0] // after Leave the Squad is gone: fall back to the first
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-[14rem_minmax(0,1fr)]">
      <ScrollCue className="md:overflow-visible md:pr-0 md:mask-none">
        <nav aria-label="Your Squads" className="flex gap-2 md:flex-col">
          {squads.map((squad) => (
            <button
              key={squad.squadId}
              type="button"
              aria-pressed={squad.squadId === selectedSquad.squadId}
              onClick={() => setSelectedSquadId(squad.squadId)}
              className={cn(
                "flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-3 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-9",
                squad.squadId === selectedSquad.squadId ? "border-primary bg-primary/10" : "border-border bg-card hover:bg-muted",
              )}
            >
              <span className="min-w-0 flex-1 truncate font-display font-semibold">{squad.name}</span>
              <RolePill role={squad.role} />
            </button>
          ))}
        </nav>
      </ScrollCue>
      <section key={selectedSquad.squadId} aria-label={selectedSquad.name} className="rounded-xl border border-border bg-card p-4">
        <SquadDetail squad={selectedSquad} />
      </section>
    </div>
  )
}
