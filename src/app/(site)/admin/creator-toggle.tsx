"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { setCanCreateSquads } from "@/app/actions/squads"
import { AlertDialog, AlertDialogClose, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"

/** Switch "can create Squads" for one User: on applies at once, off asks Revoke / Keep first; refreshes the page when done. */
export function CreatorToggle({ userId, userName, canCreateSquads }: { userId: string; userName: string; canCreateSquads: boolean }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [isConfirmOpen, setIsConfirmOpen] = useState(false)
  const change = (nextCanCreateSquads: boolean) => startTransition(async () => {
    try {
      setError(null)
      await setCanCreateSquads(userId, nextCanCreateSquads)
      router.refresh()
    } catch {
      setError("Couldn't save. Try again")
    }
  })
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex min-w-0 items-center gap-2">
        <Switch
          checked={canCreateSquads}
          disabled={isPending}
          aria-label={`Can create Squads: ${userName}`}
          onCheckedChange={(nextChecked) => (nextChecked ? change(true) : setIsConfirmOpen(true))}
        />
        <span aria-hidden="true" data-testid="creator-label" className={`min-w-0 text-xs leading-tight ${canCreateSquads ? "" : "text-muted-foreground"}`}>{canCreateSquads ? "Creator" : "Not a Creator"}</span>
      </div>
      <AlertDialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogTitle>Revoke Squad creation?</AlertDialogTitle>
          <AlertDialogDescription>{userName} will no longer be able to create Squads. Squads they already own stay as they are.</AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="outline" className="max-md:h-11" />}>Keep</AlertDialogClose>
            <AlertDialogClose render={<Button variant="destructive" className="max-md:h-11" onClick={() => change(false)} />}>Revoke</AlertDialogClose>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {error && <span role="alert" className="text-xs text-destructive">{error}</span>}
    </div>
  )
}
