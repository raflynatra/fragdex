"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "@/components/ui/popover"

type Props = { riotId: string; isAdmin: boolean; otherTrackedCount: number; isBusy?: boolean; onConfirm: () => void }

/** Remove confirm, or a guard explaining why the player cannot be removed (the button stays enabled so it can explain itself). */
export function RemovePlayerPopover({ riotId, isAdmin, otherTrackedCount, isBusy, onConfirm }: Props) {
  const [isOpen, setIsOpen] = useState(false)
  const guard =
    otherTrackedCount === 0
      ? { title: `${riotId} is the only Tracked Player`, body: "Add another player first." }
      : isAdmin
        ? { title: `${riotId} is the admin`, body: "Make another player admin first, then remove this one." }
        : null

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger
        render={<Button variant="ghost" disabled={isBusy} className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive" />}
      >
        Remove<span className="sr-only"> {riotId}</span>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72">
        <PopoverTitle>{guard ? guard.title : `Remove ${riotId}?`}</PopoverTitle>
        <PopoverDescription>
          {guard ? guard.body : "They disappear from Home and Squad now. You can undo for 24 hours, then their data is purged."}
        </PopoverDescription>
        <div className="flex justify-end gap-2">
          {guard ? (
            <Button size="sm" onClick={() => setIsOpen(false)}>OK</Button>
          ) : (
            <>
              <Button size="sm" variant="outline" autoFocus onClick={() => setIsOpen(false)}>Cancel</Button>
              <Button size="sm" variant="destructive" onClick={() => { setIsOpen(false); onConfirm() }}>Remove</Button>
            </>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
