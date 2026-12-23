import Link from "next/link"
import { MAX_COMPARE_PLAYERS } from "@/lib/compare"
import { AddPlayerPopover } from "./add-player-popover"

export interface PlayerChip { riotId: string; removeHref: string }

/** One chip per selected player (x removes via the URL) plus the "+ Add" popover while under 5 players. */
export function ChipRow({ chips, addOptions }: { chips: PlayerChip[]; addOptions: { riotId: string; href: string }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {chips.map((chip) => (
        <span key={chip.riotId} className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/30 py-1 pl-3 pr-1 text-sm max-md:py-0">
          {chip.riotId}
          <Link href={chip.removeHref} aria-label={`Remove ${chip.riotId}`} className="inline-flex items-center justify-center rounded-full px-2 text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:size-11">×</Link>
        </span>
      ))}
      {chips.length < MAX_COMPARE_PLAYERS && <AddPlayerPopover key={chips.map((chip) => chip.riotId).join(",")} options={addOptions} defaultOpen={chips.length === 1} />}
    </div>
  )
}
