"use client"

import { useState, useTransition } from "react"
import { regenerateInviteLink } from "@/app/actions/members"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export function InviteLinkControls({ squadSlug, inviteUrl }: { squadSlug: string; inviteUrl: string }) {
  const [isPending, startTransition] = useTransition()
  const [status, setStatus] = useState("")

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(inviteUrl)
      setStatus("Invite link copied")
    } catch {
      setStatus("Couldn't copy. Select the link and copy it by hand")
    }
  }

  function regenerate() {
    startTransition(async () => {
      try {
        await regenerateInviteLink(squadSlug)
        setStatus("New invite link ready. The old one no longer works")
      } catch {
        setStatus("Couldn't load this. Try again")
      }
    })
  }

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor="invite-link" className="text-sm text-muted-foreground">Anyone with this link can join the Squad once signed in.</label>
      <div className="flex flex-wrap gap-2">
        <Input id="invite-link" readOnly value={inviteUrl} className="min-w-0 flex-1 font-mono" onFocus={(event) => event.currentTarget.select()} />
        <Button type="button" onClick={copyLink}>Copy link</Button>
        <Button type="button" variant="outline" onClick={regenerate} disabled={isPending}>Regenerate</Button>
      </div>
      <p role="status" className="min-h-5 text-sm text-muted-foreground">{status}</p>
    </div>
  )
}
