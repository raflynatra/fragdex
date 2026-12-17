"use client"

import { useEffect, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { addPlayer, makeAdmin, removePlayer, undoRemovePlayer } from "@/app/actions/players"
import { EmptyBox } from "@/components/layout/state-box"
import { isTrackedRow, newlyBackfilledRiotIds, type PlayerRowData } from "@/lib/player-rows"
import { AddPlayerForm } from "./add-player-form"
import { PlayerRow } from "./player-row"

type AgentIcon = { iconUrl: string | null; name: string }
type Props = { rows: PlayerRowData[]; rowAgents: Record<string, AgentIcon>; nowMs: number; squadSlug: string; carriedQuery: string; defaultRegion: string }

const COUNTDOWN_TICK_MS = 60_000
const SERVER_ERROR = "Couldn't load this. Try again"

export function PlayerEditor({ rows, rowAgents, nowMs, squadSlug, carriedQuery, defaultRegion }: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [clockMs, setClockMs] = useState(nowMs)
  const [announcement, setAnnouncement] = useState("")
  const [dismissedIds, setDismissedIds] = useState<string[]>([])
  const [busyId, setBusyId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const focusUndoOf = useRef<string | null>(null)
  const previousRows = useRef(rows)

  useEffect(() => {
    const clockTimer = setInterval(() => setClockMs(Date.now()), COUNTDOWN_TICK_MS)
    return () => clearInterval(clockTimer)
  }, [])

  // after Remove, focus follows the row to its Undo button
  useEffect(() => {
    const puuid = focusUndoOf.current
    if (puuid && rows.some((row) => row.puuid === puuid && row.status === "removed")) {
      focusUndoOf.current = null
      document.getElementById(`undo-${puuid}`)?.focus()
    }
  }, [rows])

  // announce a backfill finishing between refreshes (never on first load)
  useEffect(() => {
    const [finishedRiotId] = newlyBackfilledRiotIds(previousRows.current, rows)
    previousRows.current = rows
    if (finishedRiotId) setAnnouncement(`${finishedRiotId} backfill complete.`)
  }, [rows])

  const visibleRows = rows.filter((row) => !dismissedIds.includes(row.id))
  const trackedRows = visibleRows.filter(isTrackedRow)
  const backfillingCount = visibleRows.filter((row) => row.status === "backfilling").length

  /** Runs a queued change for one row; the page refreshes so the projected row appears. */
  function runRowAction(row: PlayerRowData, run: (puuid: string) => Promise<{ ok: boolean; error?: string }>, success: string) {
    setActionError(null)
    setBusyId(row.id)
    startTransition(async () => {
      try {
        const result = await run(row.puuid!)
        if (result.ok) setAnnouncement(success)
        else setActionError(result.error ?? SERVER_ERROR)
      } catch {
        setActionError(SERVER_ERROR)
      }
      setBusyId(null)
      router.refresh()
    })
  }

  async function handleAdd(riotId: string, region: string) {
    try {
      const result = await addPlayer(riotId, region)
      if (!result.ok) return result.error
      setAnnouncement(`Looking up ${riotId}.`)
      router.refresh()
      return null
    } catch {
      return SERVER_ERROR
    }
  }

  return (
    <>
      <p className="mb-4 text-sm text-muted-foreground">
        {trackedRows.length} Tracked {trackedRows.length === 1 ? "Player" : "Players"}
        {backfillingCount > 0 && ` · ${backfillingCount} backfilling`}
      </p>
      <p role="status" aria-live="polite" className="sr-only">{announcement}</p>
      <div className="space-y-6 lg:grid lg:grid-cols-[20rem_1fr] lg:items-start lg:gap-6 lg:space-y-0">
        <section aria-labelledby="add-heading">
          <AddPlayerForm onAdd={handleAdd} defaultRegion={defaultRegion} />
        </section>
        <section aria-labelledby="list-heading">
          {actionError && <p role="alert" className="mb-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">{actionError}</p>}
          {visibleRows.length === 0 ? (
            <>
              <h2 id="list-heading" className="mb-3 font-display text-lg font-semibold uppercase tracking-wider">Tracked players</h2>
              <EmptyBox message="No Tracked Player yet" hint="Add a Riot ID on the left. The first player you add becomes the admin." />
            </>
          ) : (
            <div className="overflow-hidden rounded-lg border border-border bg-card">
              <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
                <h2 id="list-heading" className="font-display text-lg font-semibold uppercase tracking-wider">Tracked players</h2>
                <span className="font-mono text-xs text-muted-foreground">{trackedRows.length}</span>
              </div>
              <ul className="divide-y divide-border">
                {visibleRows.map((row) => (
                  <PlayerRow
                    key={row.id}
                    row={row}
                    agent={rowAgents[row.id] ?? null}
                    nowMs={Math.max(clockMs, nowMs)}
                    squadSlug={squadSlug}
                    carriedQuery={carriedQuery}
                    otherTrackedCount={trackedRows.filter((trackedRow) => trackedRow.id !== row.id).length}
                    isBusy={isPending && busyId === row.id}
                    onMakeAdmin={() => runRowAction(row, makeAdmin, `${row.riotId} is now admin.`)}
                    onRemove={() => { focusUndoOf.current = row.puuid; runRowAction(row, removePlayer, `${row.riotId} removed. Undo available for 24 hours.`) }}
                    onUndo={() => runRowAction(row, undoRemovePlayer, `${row.riotId} restored.`)}
                    onDismiss={() => setDismissedIds((current) => [...current, row.id])}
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
