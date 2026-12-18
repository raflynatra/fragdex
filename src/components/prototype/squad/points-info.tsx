"use client"

import { Info } from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

/** The long MVP points footnote, moved into an info popover (audit Squad 2). */
export function PointsInfo() {
  return (
    <Popover>
      <PopoverTrigger aria-label="How Squad MVP points work" className="inline-flex size-6 cursor-pointer items-center justify-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
        <Info aria-hidden className="size-4" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 max-w-[calc(100vw-1rem)]">
        <p>Points per Award: 1st 3, 2nd 2, 3rd 1.</p>
        <p className="text-muted-foreground">Players sharing a placement each get its points. Only ranked players (10+ Matches in this Mode and Act) compete.</p>
      </PopoverContent>
    </Popover>
  )
}
