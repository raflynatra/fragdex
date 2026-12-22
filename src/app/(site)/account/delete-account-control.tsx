"use client"

import { useState, useTransition } from "react"
import { cn } from "cn"
import { createAuthClient } from "better-auth/react"
import { deleteAccount } from "@/app/actions/account"
import { destructiveConfirmClassName, destructiveTriggerClassName } from "@/components/atoms/destructive-style"
import { Button } from "@/components/ui/button"

const authClient = createAuthClient()
const SERVER_ERROR = "Something went wrong. Try again."

/** Two-step "Delete account". While the User owns a Squad it is disabled and the reason is named (the server enforces the same rule). On success the browser is sent to sign-in. */
export function DeleteAccountControl({ ownedSquadNames }: { ownedSquadNames: string[] }) {
  const [isConfirming, setIsConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const isBlocked = ownedSquadNames.length > 0

  function handleDelete() {
    setError(null)
    startTransition(async () => {
      try {
        const result = await deleteAccount()
        if (!result.ok) {
          setError(result.error)
          return
        }
        try { await authClient.signOut() } catch { /* the session is already gone with the user */ }
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.href = "/sign-in" // hard navigation: drop every cached page of the deleted User
      } catch {
        setError(SERVER_ERROR)
      }
    })
  }

  return (
    <div className="mt-3 space-y-3 rounded-xl border border-destructive/40 bg-card p-4">
      <ul className="list-disc space-y-0.5 pl-5 text-sm text-muted-foreground">
        <li>Your sign-in data and every session are removed; all devices sign out.</li>
        <li>You leave every Squad you are a Member of, and your Linked Players go.</li>
        <li>Squads you own must be transferred or deleted first.</li>
      </ul>
      {isBlocked && <p id="delete-account-reason" className="rounded-md bg-destructive/10 px-3 py-2 text-sm wrap-anywhere">You own {ownedSquadNames.join(", ")}. Transfer ownership or delete {ownedSquadNames.length > 1 ? "them" : "it"} before deleting your account.</p>}
      <div className="flex flex-wrap items-center gap-2">
        {isBlocked ? (
          <Button size="sm" variant="outline" className="max-md:h-11" disabled aria-describedby="delete-account-reason">Delete account</Button>
        ) : isConfirming ? (
          <>
            <Button size="sm" variant="outline" className={cn("max-md:h-11", destructiveConfirmClassName)} disabled={isPending} onClick={handleDelete}>Confirm delete account</Button>
            <Button size="sm" variant="outline" className="max-md:h-11" autoFocus onClick={() => { setIsConfirming(false); setError(null) }}>Cancel</Button>
          </>
        ) : (
          <Button size="sm" variant="outline" className={cn("max-md:h-11", destructiveTriggerClassName)} onClick={() => setIsConfirming(true)}>Delete account</Button>
        )}
      </div>
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </div>
  )
}
