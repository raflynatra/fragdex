import Link from "next/link"
import { AgentIcon } from "@/components/atoms/agent-icon"
import { RiotId } from "@/components/atoms/riot-id"
import { Button } from "@/components/ui/button"
import type { PlayerRowData } from "@/lib/player-rows"
import { carryParams, profileHref } from "@/lib/act-filter"
import { cn } from "cn"
import { PlayerStatus } from "./player-status"
import { RemovePlayerPopover } from "./remove-player-popover"

type Props = {
  row: PlayerRowData
  agent: { iconUrl: string | null; name: string } | null
  nowMs: number
  squadSlug: string
  carriedQuery: string
  otherTrackedCount: number
  isBusy: boolean
  onRemove: () => void
  onUndo: () => void
  onDismiss: () => void
}

export function PlayerRow({ row, agent, nowMs, squadSlug, carriedQuery, otherTrackedCount, isBusy, onRemove, onUndo, onDismiss }: Props) {
  const [name] = row.riotId.split("#")
  const isLinked = row.status === "active" || row.status === "backfilling" || row.status === "queued"

  if (row.status === "error") {
    return (
      <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
        <div role="alert" className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <span className="min-w-0 flex-1">{row.message}</span>
          <Button size="sm" variant="ghost" className="max-md:h-11" onClick={onDismiss}>Dismiss<span className="sr-only"> {row.riotId}</span></Button>
        </div>
      </li>
    )
  }

  const isLookingUp = row.status === "looking-up"
  return (
    <li className={cn("flex items-center gap-3 px-4 py-2 hover:bg-accent/40 xl:py-3", row.status === "removed" && "opacity-60")}>
      <AgentIcon
        iconUrl={agent?.iconUrl ?? null}
        name={agent?.name ?? name}
        size="lg"
      />
      {/* Below xl: the name on one line, Region and status under it, the action on the right. From xl: columns. */}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5 xl:gap-x-3">
        {isLinked ? (
          <Link
            href={carryParams(profileHref(squadSlug, row.riotId), new URLSearchParams(carriedQuery))}
            className="flex min-w-0 flex-1 basis-full rounded-md xl:basis-0 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            <RiotId riotId={row.riotId} />
          </Link>
        ) : (
          <RiotId riotId={row.riotId} className="flex-1 basis-full xl:basis-0" />
        )}
        <div className="flex shrink-0 items-center gap-2 self-start xl:w-24 xl:self-auto">
          <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-xs uppercase text-muted-foreground">{row.region}</span>
        </div>
        <div className="grid min-w-0 flex-1 xl:w-56 xl:flex-none"><PlayerStatus row={row} nowMs={nowMs} /></div>
      </div>
      {/* fixed-width slot on xl+ so the badge and status columns line up on rows with fewer or no actions */}
      <div className={cn("flex shrink-0 justify-end gap-2 xl:w-44", isLookingUp && "hidden xl:flex")}>
        {!isLookingUp && (row.status === "removed" ? (
          <Button id={`undo-${row.puuid}`} variant="outline" className="max-md:h-11" disabled={isBusy} onClick={onUndo}>Undo<span className="sr-only"> {row.riotId}</span></Button>
        ) : (
          <>
            <RemovePlayerPopover riotId={row.riotId} otherTrackedCount={otherTrackedCount} isBusy={isBusy} onConfirm={onRemove} />
          </>
        ))}
      </div>
    </li>
  )
}
