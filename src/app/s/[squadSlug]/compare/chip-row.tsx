import Link from "next/link"
import { MAX_COMPARE_PLAYERS } from "@/lib/compare"
import { AddPlayerPopover } from "./add-player-popover"

export interface PlayerChip { riotId: string; removeHref: string }

/** One chip per selected player (x removes via the URL) plus the "+ add" popover while under 5 players. */
export function ChipRow({ chips, addOptions }: { chips: PlayerChip[]; addOptions: { riotId: string; href: string }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {chips.map((chip) => (
        <span key={chip.riotId} className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/30 py-1 pl-3 pr-1 text-sm">
          {chip.riotId}
          <Link href={chip.removeHref} aria-label={`Remove ${chip.riotId}`} className="rounded-full px-2 text-muted-foreground hover:bg-muted hover:text-foreground">×</Link>
        </span>
      ))}
      {chips.length < MAX_COMPARE_PLAYERS && <AddPlayerPopover key={chips.map((chip) => chip.riotId).join(",")} options={addOptions} defaultOpen={chips.length === 1} />}
    </div>
  )
}
