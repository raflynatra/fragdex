"use client"

import { useState, useTransition } from "react"
import { createAuthClient } from "better-auth/react"
import { deleteAccount } from "@/app/actions/account"
import { Button } from "@/components/ui/button"

const authClient = createAuthClient()
const SERVER_ERROR = "Something went wrong. Try again."

/** Two-step "Delete account"; blocked messages show inline. On success the browser is sent to sign-in. */
export function DeleteAccountControl() {
  const [isConfirming, setIsConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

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
    <div className="mt-3 max-w-xl space-y-2 rounded-lg border border-destructive/40 bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Deletes your account, sessions and Squad memberships. Squads you own must be transferred or deleted first.</p>
        {isConfirming ? (
          <div className="flex gap-2">
            <Button size="sm" variant="destructive" disabled={isPending} onClick={handleDelete}>Confirm delete account</Button>
            <Button size="sm" variant="outline" autoFocus onClick={() => { setIsConfirming(false); setError(null) }}>Cancel</Button>
          </div>
        ) : (
          <Button variant="ghost" className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive" onClick={() => setIsConfirming(true)}>Delete account</Button>
        )}
      </div>
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </div>
  )
}
