"use client"

import Link from "next/link"
import { useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { leaveSquad, setLinkedPlayer } from "@/app/actions/account"
import { Button } from "@/components/ui/button"
import type { AccountSquad } from "@/db/account"

const SERVER_ERROR = "Something went wrong. Try again."
const NONE = ""

/** One Squad of the User: its link, role, Linked Player picker (saves on change) and a two-step Leave. */
export function SquadRow({ squad }: { squad: AccountSquad }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [isSaved, setIsSaved] = useState(false)
  const [isConfirmingLeave, setIsConfirmingLeave] = useState(false)
  const leaveButtonRef = useRef<HTMLButtonElement>(null)
  const selectId = `linked-player-${squad.squadId}`

  function run(action: () => Promise<{ ok: true } | { ok: false; error: string }>, onDone: () => void) {
    setError(null)
    setIsSaved(false)
    startTransition(async () => {
      try {
        const result = await action()
        if (result.ok) onDone()
        else setError(result.error)
      } catch {
        setError(SERVER_ERROR)
      }
    })
  }

  return (
    <li className="space-y-2 rounded-lg border border-border bg-muted/30 p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Link href={`/s/${squad.slug}`} className="rounded-md font-display text-lg font-semibold outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">{squad.name}</Link>
        <span className="text-sm capitalize text-muted-foreground">{squad.role}</span>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <label htmlFor={selectId} className="text-sm">Linked Player</label>
        <select
          id={selectId}
          className="h-9 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          value={squad.linkedPuuid ?? NONE}
          disabled={isPending}
          onChange={(event) => {
            const puuid = event.target.value === NONE ? null : event.target.value
            run(() => setLinkedPlayer(squad.slug, puuid), () => { setIsSaved(true); router.refresh() })
          }}
        >
          <option value={NONE}>None</option>
          {squad.trackedPlayers.map((trackedPlayer) => <option key={trackedPlayer.puuid} value={trackedPlayer.puuid}>{trackedPlayer.riotId}</option>)}
        </select>
        <span role="status" aria-live="polite" className="text-xs text-muted-foreground">{isSaved ? "Saved" : ""}</span>
        <div className="ml-auto flex items-center gap-2">
          {isConfirmingLeave ? (
            <>
              <Button size="sm" variant="destructive" disabled={isPending} onClick={() => run(() => leaveSquad(squad.slug), () => router.refresh())}>
                Confirm leave {squad.name}
              </Button>
              <Button size="sm" variant="outline" onClick={() => { setIsConfirmingLeave(false); setError(null); requestAnimationFrame(() => leaveButtonRef.current?.focus()) }}>Cancel</Button>
            </>
          ) : (
            <Button ref={leaveButtonRef} size="sm" variant="ghost" className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive" onClick={() => setIsConfirmingLeave(true)}>
              Leave {squad.name}
            </Button>
          )}
        </div>
      </div>
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </li>
  )
}
