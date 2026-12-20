"use client"

import Link from "next/link"
import { useState } from "react"
import { Search } from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

/** Search over the Squad's Tracked Players; a result opens that Profile. */
export function PlayerSearch({ trackedPlayers }: { trackedPlayers: { riotId: string; href: string }[] }) {
  const [query, setQuery] = useState("")
  const [isOpen, setIsOpen] = useState(false)
  const matching = trackedPlayers.filter((player) => player.riotId.toLowerCase().includes(query.trim().toLowerCase()))
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger aria-label="Search players" className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-border bg-card px-2.5 text-sm text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-muted sm:min-h-9 sm:min-w-9 lg:w-44 lg:justify-start">
        <Search className="size-4 shrink-0" aria-hidden />
        <span className="hidden truncate lg:inline">Search players</span>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 max-w-[calc(100vw-1rem)]">
        <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Riot ID" aria-label="Player name" className="h-9 w-full rounded-md border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        <ul className="flex max-h-64 flex-col overflow-y-auto">
          {matching.map((player) => (
            <li key={player.riotId}>
              <Link href={player.href} onClick={() => setIsOpen(false)} className="flex min-h-11 items-center rounded-md px-2 py-1.5 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9">
                <span className="truncate">{player.riotId}</span>
              </Link>
            </li>
          ))}
          {matching.length === 0 && <li className="px-2 py-1.5 text-sm text-muted-foreground">No Tracked Player matches</li>}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
