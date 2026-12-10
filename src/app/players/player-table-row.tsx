import Link from "next/link"
import { AgentIcon } from "@/components/atoms/agent-icon"
import { Button } from "@/components/ui/button"
import { carryParams, profileHref } from "@/lib/act-filter"
import { cn } from "cn"
import type { PlayerRowData } from "./player-editor"
import { PlayerStatus } from "./player-status"
import { RemovePlayerPopover } from "./remove-player-popover"

type Props = {
  row: PlayerRowData
  nowMs: number
  carriedQuery: string
  otherTrackedCount: number
  onMakeAdmin: () => void
  onRemove: () => void
  onUndo: () => void
  onDismiss: () => void
}

const cellClassName = "px-4 py-2 align-middle"

/** Variant C: one dense table row per player. */
export function PlayerTableRow({ row, nowMs, carriedQuery, otherTrackedCount, onMakeAdmin, onRemove, onUndo, onDismiss }: Props) {
  const [name, tag] = row.riotId.split("#")
  const isLinked = row.status === "active" || row.status === "backfilling" || row.status === "queued"
  const idContent = (
    <>
      {name}
      {tag !== undefined && <span className="text-muted-foreground">#{tag}</span>}
    </>
  )

  if (row.status === "error") {
    return (
      <tr>
        <td colSpan={4} className={cellClassName}>
          <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-1.5 text-xs text-destructive">
            <span className="min-w-0 flex-1">{row.message}</span>
            <Button size="sm" variant="ghost" onClick={onDismiss}>Dismiss<span className="sr-only"> {row.riotId}</span></Button>
          </div>
        </td>
      </tr>
    )
  }

  return (
    <tr className={cn("hover:bg-accent/40", row.status === "removed" && "opacity-60")}>
      <td className={cellClassName}>
        <div className="flex items-center gap-3">
          <AgentIcon
            iconUrl={row.agent?.iconUrl ?? null}
            name={row.agent?.name ?? name}
            size="sm"
            className={cn(row.isAdmin && "ring-2 ring-primary ring-offset-2 ring-offset-card")}
          />
          {isLinked ? (
            <Link
              href={carryParams(profileHref(row.riotId), new URLSearchParams(carriedQuery))}
              className="min-w-0 truncate rounded-md font-display text-base font-semibold outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              {idContent}
            </Link>
          ) : (
            <span className="min-w-0 truncate font-display text-base font-semibold">{idContent}</span>
          )}
          {row.isAdmin && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs text-primary">Admin</span>}
        </div>
      </td>
      <td className={cellClassName}>
        <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-xs uppercase text-muted-foreground">{row.region}</span>
      </td>
      <td className={cn(cellClassName, "min-w-52")}><PlayerStatus row={row} nowMs={nowMs} /></td>
      <td className={cellClassName}>
        <div className="flex justify-end gap-1.5">
          {row.status === "removed" ? (
            <Button id={`undo-${row.id}`} size="sm" variant="outline" onClick={onUndo}>Undo<span className="sr-only"> {row.riotId}</span></Button>
          ) : (
            <>
              {!row.isAdmin && (
                <Button size="sm" variant="outline" disabled={row.status === "looking-up"} onClick={onMakeAdmin}>
                  Make admin<span className="sr-only"> for {row.riotId}</span>
                </Button>
              )}
              <RemovePlayerPopover riotId={row.riotId} isAdmin={row.isAdmin} otherTrackedCount={otherTrackedCount} onConfirm={onRemove} />
            </>
          )}
        </div>
      </td>
    </tr>
  )
}
