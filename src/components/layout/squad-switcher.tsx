"use client"

import Link from "next/link"
import { useState } from "react"
import { Check, ChevronsUpDown, Plus } from "lucide-react"
import { cn } from "cn"
import { RolePill } from "@/components/atoms/pills"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

export type SwitcherSquad = { slug: string; name: string; role: "owner" | "member" }

const menuItemClassName = "flex min-h-11 items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9"

/** Squad switcher: every Squad the User belongs to with their role, plus Create a Squad for Creators. `currentSlug` is null outside a Squad (Account, Admin). */
export function SquadSwitcher({ squads, currentSlug, isCreator }: { squads: SwitcherSquad[]; currentSlug: string | null; isCreator: boolean }) {
  const [isOpen, setIsOpen] = useState(false)
  const currentName = squads.find((squad) => squad.slug === currentSlug)?.name ?? "Squads"
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger aria-label={currentSlug ? `Squad: ${currentName}. Switch Squad` : "Switch Squad"} className="flex min-h-11 w-40 min-w-0 cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-3 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-muted sm:min-h-9 sm:w-60">
        <span className="min-w-0 flex-1 truncate font-semibold">{currentName}</span>
        <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 max-w-[calc(100vw-1rem)] gap-1">
        <p className="px-2 pt-1 text-xs text-muted-foreground">Your Squads</p>
        <nav aria-label="Squads" className="flex flex-col">
          {squads.map((squad) => (
            <Link key={squad.slug} href={`/s/${squad.slug}`} aria-current={squad.slug === currentSlug ? "page" : undefined} onClick={() => setIsOpen(false)} className={menuItemClassName}>
              <Check className={cn("size-4 shrink-0", squad.slug === currentSlug ? "text-primary" : "invisible")} aria-hidden />
              <span className="min-w-0 flex-1 truncate">{squad.name}</span>
              <RolePill role={squad.role} />
            </Link>
          ))}
        </nav>
        {isCreator && (
          <Link href="/?create=1" onClick={() => setIsOpen(false)} className={cn(menuItemClassName, "border-t border-border")}>
            <Plus className="size-4 text-muted-foreground" aria-hidden /> Create a Squad
          </Link>
        )}
      </PopoverContent>
    </Popover>
  )
}
