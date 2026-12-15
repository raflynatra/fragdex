import { ProgressBar } from "@/components/atoms/progress-bar"
import { StatusDot } from "@/components/atoms/status-dot"
import type { PlayerRowData } from "@/lib/player-rows"
import { describeProgress } from "@/lib/sync-chip"
import { formatUndoTimeLeft } from "@/lib/tracked-player-input"

const mutedMono = "font-mono text-xs text-muted-foreground"

export function PlayerStatus({ row, nowMs }: { row: PlayerRowData; nowMs: number }) {
  if (row.status === "looking-up") {
    return <span className="inline-flex items-center gap-2 font-mono text-xs text-primary"><StatusDot active />Looking up…</span>
  }
  if (row.status === "queued") {
    return <span className={`inline-flex items-center gap-2 ${mutedMono}`}><StatusDot />{describeProgress({ kind: "backfill", status: "pending", progress: null })}</span>
  }
  if (row.status === "backfilling") {
    // the worker gives no total: same string as the header chip, indeterminate bar, never an invented percentage
    const text = describeProgress({ kind: "backfill", status: "running", progress: { page: 0, matchesSaved: row.saved ?? 0 } })
    return (
      <div className="space-y-1.5">
        <span className="inline-flex items-center gap-2 rounded-full bg-primary/15 px-2 py-0.5 font-mono text-xs text-primary"><StatusDot active />{text}</span>
        <ProgressBar label={`Backfill progress for ${row.riotId}`} />
      </div>
    )
  }
  if (row.status === "removed") {
    return <span className={mutedMono}>Removed · {formatUndoTimeLeft(row.removedAt ?? nowMs, nowMs)} to undo</span>
  }
  return <span className={`inline-flex items-center gap-2 ${mutedMono}`}><StatusDot />Active</span>
}
