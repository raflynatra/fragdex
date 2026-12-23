"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useState, type FormEvent } from "react"
import { cn } from "cn"
import { Search } from "lucide-react"
import { AgentIcon } from "@/components/atoms/agent-icon"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { carryParams } from "@/lib/act-filter"

/** `pictureUrl`: the player card, else the main agent. */
type SearchablePlayer = { riotId: string; href: string; pictureUrl: string | null }

/** The open popover's content. It unmounts on close, so every search starts empty. */
function PlayerSearchResults({ trackedPlayers, onNavigate }: { trackedPlayers: SearchablePlayer[]; onNavigate: () => void }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [query, setQuery] = useState("")
  const searchText = query.trim().toLowerCase()
  const matching = trackedPlayers.filter((player) => player.riotId.toLowerCase().includes(searchText))
  const enterTarget = searchText ? matching[0] : undefined // Enter on an empty box would open an arbitrary player

  function openFirstMatch(event: FormEvent) {
    event.preventDefault()
    if (!enterTarget) return
    router.push(carryParams(enterTarget.href, searchParams))
    onNavigate()
  }

  return (
    <>
      <form onSubmit={openFirstMatch}>
        <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Riot ID" aria-label="Player name" enterKeyHint="go" className="h-9 w-full rounded-md border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
      </form>
      <ul className="flex max-h-64 flex-col overflow-y-auto">
        {matching.map((player) => (
          <li key={player.riotId}>
            <Link href={carryParams(player.href, searchParams)} onClick={onNavigate} className={cn("flex min-h-11 items-center gap-2.5 rounded-md px-2 py-1.5 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9", player === enterTarget && "bg-accent")}>
              <span aria-hidden className="inline-flex shrink-0"><AgentIcon iconUrl={player.pictureUrl} name={player.riotId} size="sm" showTitle={false} /></span>
              <span className="truncate">{player.riotId}</span>
            </Link>
          </li>
        ))}
        {matching.length === 0 && <li className="px-2 py-1.5 text-sm text-muted-foreground">No Tracked Player matches</li>}
      </ul>
    </>
  )
}

/** Search over the Squad's Tracked Players; a result (or Enter, for the first match) opens that Profile with the current Mode and Act. */
export function PlayerSearch({ trackedPlayers }: { trackedPlayers: SearchablePlayer[] }) {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger aria-label="Search players" className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-border bg-card px-2.5 text-sm text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-muted sm:min-h-9 sm:min-w-9 lg:w-44 lg:justify-start">
        <Search className="size-4 shrink-0" aria-hidden />
        <span className="hidden truncate lg:inline">Search players</span>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 max-w-[calc(100vw-1rem)]">
        <PlayerSearchResults trackedPlayers={trackedPlayers} onNavigate={() => setIsOpen(false)} />
      </PopoverContent>
    </Popover>
  )
}
