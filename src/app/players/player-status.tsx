import { ProgressBar } from "@/components/atoms/progress-bar"
import { StatusDot } from "@/components/atoms/status-dot"
import { describeProgress } from "@/lib/sync-chip"
import type { PlayerRowData } from "./player-editor"

const HOUR_MS = 60 * 60_000

function formatTimeLeft(removedAt: number, nowMs: number) {
  const minutesLeft = Math.max(0, Math.ceil((removedAt + 24 * HOUR_MS - nowMs) / 60_000))
  return `${Math.floor(minutesLeft / 60)}h ${minutesLeft % 60}m left`
}

const mutedMono = "font-mono text-xs text-muted-foreground"

export function PlayerStatus({ row, nowMs }: { row: PlayerRowData; nowMs: number }) {
  if (row.status === "looking-up") {
    return <span className="inline-flex items-center gap-2 font-mono text-xs text-primary"><StatusDot active />Looking up…</span>
  }
  if (row.status === "queued") {
    return <span className={`inline-flex items-center gap-2 ${mutedMono}`}><StatusDot />{describeProgress({ kind: "backfill", status: "pending", progress: null })}</span>
  }
  if (row.status === "backfilling") {
    const hasTotal = row.percent != null
    // same string as the header chip when there is no total; never invent a percentage
    const text = hasTotal ? `Backfilling ${row.percent}%` : describeProgress({ kind: "backfill", status: "running", progress: { page: 0, matchesSaved: row.saved ?? 0 } })
    return (
      <div className="space-y-1.5">
        <span className="inline-flex items-center gap-2 rounded-full bg-primary/15 px-2 py-0.5 font-mono text-xs text-primary"><StatusDot active />{text}</span>
        <ProgressBar percent={hasTotal ? row.percent! : undefined} label={`Backfill progress for ${row.riotId}`} />
      </div>
    )
  }
  if (row.status === "removed") {
    return <span className={mutedMono}>Removed · {formatTimeLeft(row.removedAt ?? nowMs, nowMs)} to undo</span>
  }
  return <span className={`inline-flex items-center gap-2 ${mutedMono}`}><StatusDot />Active</span>
}
