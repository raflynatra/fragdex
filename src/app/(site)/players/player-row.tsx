import Link from "next/link"
import { AgentIcon } from "@/components/atoms/agent-icon"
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
  onMakeAdmin: () => void
  onRemove: () => void
  onUndo: () => void
  onDismiss: () => void
}

export function PlayerRow({ row, agent, nowMs, squadSlug, carriedQuery, otherTrackedCount, isBusy, onMakeAdmin, onRemove, onUndo, onDismiss }: Props) {
  const [name, tag] = row.riotId.split("#")
  const isLinked = row.status === "active" || row.status === "backfilling" || row.status === "queued"
  const idContent = (
    <>
      <span className="truncate">{name}</span>
      {tag !== undefined && <span className="shrink-0 text-muted-foreground">#{tag}</span>}
    </>
  )

  if (row.status === "error") {
    return (
      <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
        <div role="alert" className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <span className="min-w-0 flex-1">{row.message}</span>
          <Button size="sm" variant="ghost" onClick={onDismiss}>Dismiss<span className="sr-only"> {row.riotId}</span></Button>
        </div>
      </li>
    )
  }

  const isLookingUp = row.status === "looking-up"
  return (
    <li className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 hover:bg-accent/40", row.status === "removed" && "opacity-60")}>
      <AgentIcon
        iconUrl={agent?.iconUrl ?? null}
        name={agent?.name ?? name}
        size="lg"
        className={cn(row.isAdmin && "ring-2 ring-primary ring-offset-2 ring-offset-card")}
      />
      {isLinked ? (
        <Link
          href={carryParams(profileHref(squadSlug, row.riotId), new URLSearchParams(carriedQuery))}
          className="flex min-w-0 flex-1 rounded-md font-display text-lg font-semibold outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          {idContent}
        </Link>
      ) : (
        <span className="flex min-w-0 flex-1 font-display text-lg font-semibold">{idContent}</span>
      )}
      <div className="flex shrink-0 items-center gap-2 xl:w-24">
        {row.isAdmin && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs text-primary">Admin</span>}
        <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-xs uppercase text-muted-foreground">{row.region}</span>
      </div>
      <div className="w-full pl-[52px] sm:order-last xl:order-none xl:w-56 xl:shrink-0 xl:pl-0"><PlayerStatus row={row} nowMs={nowMs} /></div>
      {/* fixed-width slot on xl+ so the badge and status columns line up on rows with fewer or no actions */}
      <div className={cn("ml-auto flex justify-end gap-2 xl:w-44", isLookingUp && "hidden xl:flex")}>
        {!isLookingUp && (row.status === "removed" ? (
          <Button id={`undo-${row.puuid}`} variant="outline" disabled={isBusy} onClick={onUndo}>Undo<span className="sr-only"> {row.riotId}</span></Button>
        ) : (
          <>
            {!row.isAdmin && (
              <Button variant="outline" disabled={isBusy} onClick={onMakeAdmin}>
                Make admin<span className="sr-only"> for {row.riotId}</span>
              </Button>
            )}
            <RemovePlayerPopover riotId={row.riotId} isAdmin={row.isAdmin} otherTrackedCount={otherTrackedCount} isBusy={isBusy} onConfirm={onRemove} />
          </>
        ))}
      </div>
    </li>
  )
}
