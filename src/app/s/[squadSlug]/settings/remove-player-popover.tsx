"use client"

import { useState } from "react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { destructiveConfirmClassName, destructiveTriggerClassName } from "@/components/atoms/destructive-style"
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "@/components/ui/popover"

type Props = { riotId: string; otherTrackedCount: number; isBusy?: boolean; onConfirm: () => void }

/** Remove confirm, or a guard explaining why the player cannot be removed (the button stays enabled so it can explain itself). */
export function RemovePlayerPopover({ riotId, otherTrackedCount, isBusy, onConfirm }: Props) {
  const [isOpen, setIsOpen] = useState(false)
  const guard =
    otherTrackedCount === 0
      ? { title: `${riotId} is the only Tracked Player`, body: "Add another player first." }
      : null

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger
        render={<Button variant="outline" disabled={isBusy} className={cn("max-md:h-11", destructiveTriggerClassName)} />}
      >
        Remove<span className="sr-only"> {riotId}</span>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72">
        <PopoverTitle>{guard ? guard.title : `Remove ${riotId}?`}</PopoverTitle>
        <PopoverDescription>
          {guard ? guard.body : "They disappear from this Squad now. You can undo for 24 hours, then their data is purged."}
        </PopoverDescription>
        <div className="flex justify-end gap-2">
          {guard ? (
            <Button size="sm" onClick={() => setIsOpen(false)}>OK</Button>
          ) : (
            <>
              <Button size="sm" variant="outline" autoFocus onClick={() => setIsOpen(false)}>Cancel</Button>
              <Button size="sm" variant="outline" className={destructiveConfirmClassName} onClick={() => { setIsOpen(false); onConfirm() }}>Remove</Button>
            </>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
