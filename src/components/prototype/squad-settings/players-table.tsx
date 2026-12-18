"use client"

import { useState } from "react"
import { ChevronRight } from "lucide-react"
import { AgentIcon } from "@/components/atoms/agent-icon"
import { ProgressBar } from "@/components/atoms/progress-bar"
import { StatusDot } from "@/components/atoms/status-dot"
import { Button } from "@/components/ui/button"
import { describeProgress } from "@/lib/sync-chip"
import { cn } from "cn"
import type { SettingsPlayer } from "./data"

type RowState = "idle" | "confirm" | "removed" | "dismissed"

const mutedMono = "font-mono text-xs text-muted-foreground"
const touchButton = "min-h-11 sm:min-h-8"

function StatusCell({ player, state }: { player: SettingsPlayer; state: RowState }) {
  if (state === "removed" || player.status === "removed") {
    return <span className={mutedMono}>Removed · {player.undoLeft ?? "23h 59m left"} to undo</span>
  }
  if (player.status === "looking-up") return <span className="inline-flex items-center gap-2 font-mono text-xs text-primary"><StatusDot active />Looking up…</span>
  if (player.status === "queued") return <span className={cn("inline-flex items-center gap-2", mutedMono)}><StatusDot />Queued for backfill</span>
  if (player.status === "backfilling") {
    return (
      <div className="space-y-1">
        <span className="inline-flex items-center gap-2 font-mono text-xs text-primary"><StatusDot active />{describeProgress({ kind: "backfill", status: "running", progress: { page: 0, matchesSaved: player.saved ?? 0 } })}</span>
        <ProgressBar label={`Backfill progress for ${player.riotId}`} />
      </div>
    )
  }
  return <span className={cn("inline-flex items-center gap-2", mutedMono)}><StatusDot />Active</span>
}

/**
 * Players as the #192 table pattern: Player always, Status from sm (below sm it sits under the name), Region only when the Squad mixes regions
 * (lg: a column; below lg: behind the row's expand). Remove is an in-row confirm and Undo is local; nothing is saved.
 */
export function PlayersTable({ players, className }: { players: SettingsPlayer[]; className?: string }) {
  const [rowStates, setRowStates] = useState<Record<string, RowState>>(() => Object.fromEntries(players.map((player) => [player.id, player.status === "removed" ? "removed" : "idle"])))
  const [expandedIds, setExpandedIds] = useState<string[]>([])
  const setState = (id: string, state: RowState) => setRowStates((previous) => ({ ...previous, [id]: state }))
  const visible = players.filter((player) => rowStates[player.id] !== "dismissed")
  const regions = [...new Set(players.map((player) => player.region))]
  const isMixed = regions.length > 1
  const trackedCount = players.filter((player) => ["active", "backfilling", "queued"].includes(rowStates[player.id] === "removed" ? "removed" : player.status)).length

  return (
    <div className={cn("rounded-lg border border-border bg-card text-sm", className)}>
      <div role="row" className="flex items-center gap-3 px-3 py-2.5 text-xs uppercase tracking-wide text-muted-foreground">
        <span role="columnheader" className="min-w-0 flex-1 pl-11">Player</span>
        <span role="columnheader" className="hidden w-56 shrink-0 sm:block">Status</span>
        {isMixed && <span role="columnheader" className="hidden w-16 shrink-0 lg:block">Region</span>}
        <span role="columnheader" className="w-24 shrink-0 text-right sm:w-24"><span className="sr-only">Actions</span></span>
        {isMixed && <span aria-hidden className="w-6 shrink-0 lg:hidden" />}
      </div>
      <ul aria-label="Tracked Players">
        {visible.map((player) => {
          const state = rowStates[player.id]
          const [name, tag] = player.riotId.split("#")
          const isOnlyTracked = trackedCount <= 1 && state !== "removed"
          const isExpanded = expandedIds.includes(player.id)
          if (player.status === "error") {
            return (
              <li key={player.id} className="border-t border-border px-3 py-2">
                <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  <span className="min-w-0 flex-1">{player.message}{player.isSample && <SampleTag />}</span>
                  <Button size="sm" variant="ghost" className={touchButton} onClick={() => setState(player.id, "dismissed")}>Dismiss<span className="sr-only"> {player.riotId}</span></Button>
                </div>
              </li>
            )
          }
          const canAct = player.status !== "looking-up"
          return (
            <li key={player.id} className={cn("border-t border-border", state === "removed" && "opacity-70")}>
              <div className="flex items-center gap-3 px-3 py-2">
                <AgentIcon iconUrl={player.iconUrl} name={name} size="lg" showTitle={false} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-base font-semibold"><span>{name}</span>{tag !== undefined && <span className="text-muted-foreground">#{tag}</span>}{player.isSample && <SampleTag />}</p>
                  <div className="sm:hidden"><StatusCell player={player} state={state} /></div>
                </div>
                <div className="hidden w-56 shrink-0 sm:block"><StatusCell player={player} state={state} /></div>
                {isMixed && <span className="hidden w-16 shrink-0 font-mono text-xs uppercase text-muted-foreground lg:block">{player.region}</span>}
                <div className="flex w-24 shrink-0 justify-end">
                  {canAct && (state === "removed" ? (
                    <Button variant="outline" className={touchButton} onClick={() => setState(player.id, "idle")}>Undo<span className="sr-only"> {player.riotId}</span></Button>
                  ) : state === "idle" ? (
                    <Button variant="outline" className={cn(touchButton, "border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive")} onClick={() => setState(player.id, "confirm")}>Remove<span className="sr-only"> {player.riotId}</span></Button>
                  ) : null)}
                </div>
                {isMixed && (
                  <button type="button" aria-expanded={isExpanded} aria-label={`Details for ${player.riotId}`} onClick={() => setExpandedIds((previous) => (isExpanded ? previous.filter((id) => id !== player.id) : [...previous, player.id]))}
                    className="grid size-6 shrink-0 place-items-center text-muted-foreground lg:hidden">
                    <ChevronRight aria-hidden className={cn("size-4 transition-transform", isExpanded && "rotate-90")} />
                  </button>
                )}
              </div>
              {isMixed && isExpanded && (
                <dl className="grid grid-cols-2 gap-2 border-t border-dashed border-border bg-muted/20 px-3 py-2.5 lg:hidden">
                  <div><dt className="text-xs uppercase tracking-wide text-muted-foreground">Region</dt><dd className="font-mono uppercase">{player.region}</dd></div>
                </dl>
              )}
              {state === "confirm" && (
                <div role="alertdialog" aria-label={`Remove ${player.riotId}?`} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-destructive/30 bg-destructive/5 px-3 py-2.5">
                  <p className="min-w-0 flex-1 text-sm">
                    {isOnlyTracked ? <><strong>{player.riotId} is the only Tracked Player.</strong> Add another player first.</> : <><strong>Remove {player.riotId}?</strong> They leave this Squad now. Undo for 24 hours, then their data is purged.</>}
                  </p>
                  <div className="flex gap-2">
                    <Button variant="outline" className={touchButton} onClick={() => setState(player.id, "idle")}>{isOnlyTracked ? "OK" : "Cancel"}</Button>
                    {!isOnlyTracked && <Button variant="destructive" className={touchButton} onClick={() => setState(player.id, "removed")}>Remove</Button>}
                  </div>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <p className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
        {isMixed ? "Players span several regions." : `Every player is in ${regions[0]?.toUpperCase() ?? "—"}, so Region is not a column.`} Removed players can be undone for 24 hours.
      </p>
    </div>
  )
}

export function SampleTag() {
  return <span className="ml-2 rounded border border-dashed border-border px-1 align-middle font-sans text-[10px] font-normal uppercase tracking-wide text-muted-foreground">sample</span>
}
