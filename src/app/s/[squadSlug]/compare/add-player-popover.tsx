"use client"

import Link from "next/link"
import { buttonVariants } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

/** "+ Add" chip: lists the other active Tracked Players, each a link that adds it to the URL. */
export function AddPlayerPopover({ options, defaultOpen = false }: { options: { riotId: string; href: string }[]; defaultOpen?: boolean }) {
  return (
    <Popover defaultOpen={defaultOpen}>
      <PopoverTrigger className={`${buttonVariants({ variant: "outline", size: "sm" })} max-md:min-h-11`}>+ Add</PopoverTrigger>
      <PopoverContent align="start">
        {options.length === 0 ? (
          <p className="text-muted-foreground">No other Tracked Players</p>
        ) : (
          <ul>
            {options.map((option) => (
              <li key={option.riotId}>
                <Link href={option.href} className="block rounded-md px-2 py-1.5 hover:bg-muted max-md:flex max-md:min-h-11 max-md:items-center">{option.riotId}</Link>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  )
}
