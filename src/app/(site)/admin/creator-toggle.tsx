"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { setCanCreateSquads } from "@/app/actions/squads"
import { AlertDialog, AlertDialogClose, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"

const buttonSizeClassName = "max-md:h-11 max-md:px-4"

/** Grant (at once) or revoke (after a Revoke / Keep confirm) "can create Squads" for one User; refreshes the page when done. */
export function CreatorToggle({ userId, userName, canCreateSquads }: { userId: string; userName: string; canCreateSquads: boolean }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const change = () => startTransition(async () => {
    try {
      setError(null)
      await setCanCreateSquads(userId, !canCreateSquads)
      router.refresh()
    } catch {
      setError("Couldn't save. Try again")
    }
  })
  return (
    <div className="flex items-center gap-2">
      {canCreateSquads ? (
        <AlertDialog>
          <AlertDialogTrigger render={<Button variant="secondary" size="sm" disabled={isPending} className={buttonSizeClassName} aria-label={`Revoke Squad creation for ${userName}`} />}>
            Revoke
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogTitle>Revoke Squad creation?</AlertDialogTitle>
            <AlertDialogDescription>{userName} will no longer be able to create Squads. Squads they already own stay as they are.</AlertDialogDescription>
            <AlertDialogFooter>
              <AlertDialogClose render={<Button variant="outline" className="max-md:h-11" />}>Keep</AlertDialogClose>
              <AlertDialogClose render={<Button variant="destructive" className="max-md:h-11" onClick={change} />}>Revoke</AlertDialogClose>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : (
        <Button variant="outline" size="sm" disabled={isPending} className={buttonSizeClassName} onClick={change} aria-label={`Allow Squad creation for ${userName}`}>
          Allow
        </Button>
      )}
      {error && <span role="alert" className="text-xs text-destructive">{error}</span>}
    </div>
  )
}
