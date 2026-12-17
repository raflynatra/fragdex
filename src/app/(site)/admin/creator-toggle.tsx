"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { setCanCreateSquads } from "@/app/actions/squads"
import { Button } from "@/components/ui/button"

/** Grant or revoke "can create Squads" for one User; refreshes the page when done. */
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
      <Button variant={canCreateSquads ? "secondary" : "outline"} size="sm" disabled={isPending} onClick={change}
        aria-label={`${canCreateSquads ? "Revoke" : "Allow"} Squad creation for ${userName}`}>
        {canCreateSquads ? "Revoke" : "Allow"}
      </Button>
      {error && <span role="alert" className="text-xs text-destructive">{error}</span>}
    </div>
  )
}
