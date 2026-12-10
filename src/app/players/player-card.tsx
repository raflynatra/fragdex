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

/** Variant B: one card per player. */
export function PlayerCard({ row, nowMs, carriedQuery, otherTrackedCount, onMakeAdmin, onRemove, onUndo, onDismiss }: Props) {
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
      <li role="alert" className="flex flex-col justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-xs text-destructive">
        <span>{row.message}</span>
        <Button size="sm" variant="ghost" className="self-end" onClick={onDismiss}>Dismiss<span className="sr-only"> {row.riotId}</span></Button>
      </li>
    )
  }

  return (
    <li className={cn("flex flex-col gap-4 rounded-lg border border-border bg-card p-4 hover:bg-accent/40", row.status === "removed" && "opacity-60")}>
      <div className="flex items-center gap-4">
        <AgentIcon
          iconUrl={row.agent?.iconUrl ?? null}
          name={row.agent?.name ?? name}
          className={cn("size-16 text-lg", row.isAdmin && "ring-2 ring-primary ring-offset-2 ring-offset-card")}
        />
        <div className="min-w-0 flex-1 space-y-1.5">
          {isLinked ? (
            <Link
              href={carryParams(profileHref(row.riotId), new URLSearchParams(carriedQuery))}
              className="block truncate rounded-md font-display text-xl font-semibold outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              {idContent}
            </Link>
          ) : (
            <span className="block truncate font-display text-xl font-semibold">{idContent}</span>
          )}
          <div className="flex items-center gap-2">
            {row.isAdmin && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs text-primary">Admin</span>}
            <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-xs uppercase text-muted-foreground">{row.region}</span>
          </div>
        </div>
      </div>
      <PlayerStatus row={row} nowMs={nowMs} />
      <div className="mt-auto flex justify-end gap-2 border-t border-border pt-3">
        {row.status === "removed" ? (
          <Button id={`undo-${row.id}`} variant="outline" onClick={onUndo}>Undo<span className="sr-only"> {row.riotId}</span></Button>
        ) : (
          <>
            {!row.isAdmin && (
              <Button variant="outline" disabled={row.status === "looking-up"} onClick={onMakeAdmin}>
                Make admin<span className="sr-only"> for {row.riotId}</span>
              </Button>
            )}
            <RemovePlayerPopover riotId={row.riotId} isAdmin={row.isAdmin} otherTrackedCount={otherTrackedCount} onConfirm={onRemove} />
          </>
        )}
      </div>
    </li>
  )
}
