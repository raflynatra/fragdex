"use client"

import { useEffect, useRef, useState } from "react"
import { EmptyBox } from "@/components/layout/state-box"
import { currentTimeMs } from "@/lib/directory"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { AddPlayerForm, REGIONS } from "./add-player-form"
import { PlayerCard } from "./player-card"
import { PlayerRow } from "./player-row"
import { PlayerTableRow } from "./player-table-row"

export type PlayerRowData = {
  id: string
  riotId: string
  region: string
  isAdmin: boolean
  status: "active" | "looking-up" | "queued" | "backfilling" | "removed" | "error"
  agent?: { iconUrl: string | null; name: string } | null
  /** Backfilling only: null when the worker gives no total. */
  percent?: number | null
  saved?: number
  removedAt?: number
  message?: string
  /** Rows added in this session advance on their own (fake backfill). */
  simulated?: boolean
}

const LOOKUP_DELAY_MS = 1500
const PROGRESS_TICK_MS = 800

function riotIdKey(riotId: string) {
  return riotId.trim().toLowerCase()
}

function isTracked(row: PlayerRowData) {
  return row.status !== "removed" && row.status !== "error"
}

function sortRows(rows: PlayerRowData[]) {
  const groupOf = (row: PlayerRowData) => (row.status === "removed" ? 2 : row.isAdmin ? 0 : 1)
  return [...rows].sort((rowA, rowB) => groupOf(rowA) - groupOf(rowB)) // stable: add order within a group
}

// ponytail: all mutations are in-memory stubs until the write API (#136/#137) exists; swap for server actions then.
export function PlayerEditor({ seedRows, nowMs, carriedQuery, variant }: { seedRows: PlayerRowData[]; nowMs: number; carriedQuery: string; variant: string }) {
  const [rows, setRows] = useState(seedRows)
  const [clockMs, setClockMs] = useState(nowMs)
  const [announcement, setAnnouncement] = useState("")
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const nextId = useRef(0)

  useEffect(() => {
    const clockTimer = setInterval(() => setClockMs(currentTimeMs()), 60_000)
    return () => clearInterval(clockTimer)
  }, [])

  // fake backfill progress for rows added in this session
  useEffect(() => {
    const progressTimer = setInterval(() => {
      setRows((currentRows) => {
        if (!currentRows.some((row) => row.simulated && row.status === "backfilling")) return currentRows
        return currentRows.map((row) => {
          if (!row.simulated || row.status !== "backfilling") return row
          const percent = Math.min(100, (row.percent ?? 0) + 12)
          if (percent < 100) return { ...row, percent, saved: (row.saved ?? 0) + 14 }
          setAnnouncement(`${row.riotId} backfill complete.`)
          return { ...row, status: "active" as const, percent: undefined }
        })
      })
    }, PROGRESS_TICK_MS)
    return () => clearInterval(progressTimer)
  }, [])

  const updateRow = (id: string, changes: Partial<PlayerRowData>) =>
    setRows((currentRows) => currentRows.map((row) => (row.id === id ? { ...row, ...changes } : row)))

  /** Returns an error message, or null when the add was accepted. */
  function addPlayer(riotId: string, region: string): string | null {
    const duplicate = rows.find((row) => row.status !== "error" && riotIdKey(row.riotId) === riotIdKey(riotId))
    if (duplicate?.status === "removed") return `${duplicate.riotId} was removed. Use Undo in the list to keep their Matches.`
    if (duplicate) return `${duplicate.riotId} is already a Tracked Player.`
    const id = `added-${nextId.current++}`
    setRows((currentRows) => [...currentRows, { id, riotId, region, isAdmin: currentRows.every((row) => !isTracked(row)), status: "looking-up" }])
    setAnnouncement(`Looking up ${riotId}.`)
    setTimeout(() => {
      if (riotId.toLowerCase().includes("nope")) {
        const regionLabel = REGIONS.find((regionOption) => regionOption.value === region)?.value.toUpperCase() ?? region.toUpperCase()
        updateRow(id, { status: "error", isAdmin: false, message: `Could not find ${riotId} in ${regionLabel}. Nothing was changed.` })
        setAnnouncement(`Could not find ${riotId}.`)
      } else {
        updateRow(id, { status: "backfilling", percent: 0, saved: 0, simulated: true })
        setAnnouncement(`${riotId} added. Backfill started.`)
      }
    }, LOOKUP_DELAY_MS)
    return null
  }

  function removePlayer(row: PlayerRowData) {
    updateRow(row.id, { status: "removed", removedAt: currentTimeMs() })
    setClockMs(currentTimeMs())
    setAnnouncement(`${row.riotId} removed. Undo available for 24 hours.`)
    setTimeout(() => document.getElementById(`undo-${row.id}`)?.focus(), 50)
  }

  function undoRemove(row: PlayerRowData) {
    updateRow(row.id, { status: "active", removedAt: undefined })
    setAnnouncement(`${row.riotId} restored.`)
  }

  function makeAdmin(row: PlayerRowData) {
    setRows((currentRows) => currentRows.map((current) => ({ ...current, isAdmin: current.id === row.id })))
    setAnnouncement(`${row.riotId} is now admin.`)
  }

  const dismissRow = (id: string) => setRows((currentRows) => currentRows.filter((row) => row.id !== id))

  const trackedCount = rows.filter(isTracked).length
  const backfillingCount = rows.filter((row) => row.status === "backfilling").length
  const trackedRows = rows.filter(isTracked)

  const rowProps = (row: PlayerRowData) => ({
    row,
    nowMs: clockMs,
    carriedQuery,
    otherTrackedCount: trackedRows.filter((trackedRow) => trackedRow.id !== row.id).length,
    onMakeAdmin: () => makeAdmin(row),
    onRemove: () => removePlayer(row),
    onUndo: () => undoRemove(row),
    onDismiss: () => dismissRow(row.id),
  })
  const sortedRows = sortRows(rows)
  const summary = (
    <p className="text-sm text-muted-foreground">
      {trackedCount} Tracked {trackedCount === 1 ? "Player" : "Players"}
      {backfillingCount > 0 && ` · ${backfillingCount} backfilling`}
    </p>
  )
  const liveRegion = <p role="status" aria-live="polite" className="sr-only">{announcement}</p>
  const listHeading = (
    <h2 id="list-heading" className="font-display text-lg font-semibold uppercase tracking-wider">Tracked players</h2>
  )

  if (variant === "B") {
    return (
      <>
        <div className="mb-4">{summary}</div>
        {liveRegion}
        <div className="space-y-6">
          <section aria-labelledby="add-heading">
            <AddPlayerForm onAdd={addPlayer} layout="bar" />
          </section>
          <section aria-labelledby="list-heading">
            <div className="mb-3 flex items-center justify-between">
              {listHeading}
              <span className="font-mono text-xs text-muted-foreground">{trackedCount}</span>
            </div>
            {rows.length === 0 ? (
              <EmptyBox message="No Tracked Player yet" hint="Add a Riot ID above. The first player you add becomes the admin." />
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {sortedRows.map((row) => <PlayerCard key={row.id} {...rowProps(row)} />)}
              </ul>
            )}
          </section>
        </div>
      </>
    )
  }

  if (variant === "C") {
    return (
      <>
        <div className="mb-4 flex items-center justify-between gap-3">
          {summary}
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger render={<Button />}>Add player</DialogTrigger>
            <DialogContent>
              <DialogTitle className="font-display text-lg font-semibold uppercase tracking-wider">Add a player</DialogTitle>
              <DialogDescription className="mb-4 text-sm text-muted-foreground">Track another player and backfill their Matches.</DialogDescription>
              <AddPlayerForm onAdd={addPlayer} layout="dialog" onAdded={() => setIsDialogOpen(false)} />
            </DialogContent>
          </Dialog>
        </div>
        {liveRegion}
        <section aria-labelledby="list-heading">
          {rows.length === 0 ? (
            <>
              <div className="mb-3">{listHeading}</div>
              <EmptyBox message="No Tracked Player yet" hint="Use Add player above. The first player you add becomes the admin." />
            </>
          ) : (
            <div className="overflow-hidden rounded-lg border border-border bg-card">
              <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
                {listHeading}
                <span className="font-mono text-xs text-muted-foreground">{trackedCount}</span>
              </div>
              <div className="max-h-[calc(100vh-16rem)] overflow-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10 bg-card text-left text-[11px] uppercase tracking-wider text-muted-foreground shadow-[0_1px_0_var(--border)]">
                    <tr>
                      <th scope="col" className="px-4 py-2 font-normal">Player</th>
                      <th scope="col" className="px-4 py-2 font-normal">Region</th>
                      <th scope="col" className="px-4 py-2 font-normal">Status</th>
                      <th scope="col" className="px-4 py-2 text-right font-normal">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {sortedRows.map((row) => <PlayerTableRow key={row.id} {...rowProps(row)} />)}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      </>
    )
  }

  return (
    <>
      <div className="mb-4">{summary}</div>
      {liveRegion}
      <div className="space-y-6 lg:grid lg:grid-cols-[20rem_1fr] lg:items-start lg:gap-6 lg:space-y-0">
        <section aria-labelledby="add-heading">
          <AddPlayerForm onAdd={addPlayer} />
        </section>
        <section aria-labelledby="list-heading">
          {rows.length === 0 ? (
            <>
              <h2 id="list-heading" className="mb-3 font-display text-lg font-semibold uppercase tracking-wider">Tracked players</h2>
              <EmptyBox message="No Tracked Player yet" hint="Add a Riot ID on the left. The first player you add becomes the admin." />
            </>
          ) : (
            <div className="overflow-hidden rounded-lg border border-border bg-card">
              <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
                <h2 id="list-heading" className="font-display text-lg font-semibold uppercase tracking-wider">Tracked players</h2>
                <span className="font-mono text-xs text-muted-foreground">{trackedCount}</span>
              </div>
              <ul className="divide-y divide-border">
                {sortRows(rows).map((row) => (
                  <PlayerRow
                    key={row.id}
                    row={row}
                    nowMs={clockMs}
                    carriedQuery={carriedQuery}
                    otherTrackedCount={trackedRows.filter((trackedRow) => trackedRow.id !== row.id).length}
                    onMakeAdmin={() => makeAdmin(row)}
                    onRemove={() => removePlayer(row)}
                    onUndo={() => undoRemove(row)}
                    onDismiss={() => dismissRow(row.id)}
                  />
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </>
  )
}
