"use client"

import Link from "next/link"
import { useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { cn } from "cn"
import { leaveSquad } from "@/app/actions/account"
import { destructiveConfirmClassName, destructiveTriggerClassName } from "@/components/atoms/destructive-style"
import { RolePill } from "@/components/atoms/pills"
import { RiotId } from "@/components/atoms/riot-id"
import { Button } from "@/components/ui/button"
import type { AccountSquad } from "@/db/account"

const SERVER_ERROR = "Something went wrong. Try again."
// The label carries the Squad name (up to 50 characters), so it wraps inside the button.
const leaveButtonClassName = "h-auto min-h-7 max-w-full shrink py-1 whitespace-normal wrap-anywhere max-md:min-h-11"
const formatJoined = (joinedAt: number) => new Date(joinedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })

/** The detail side of Account: one Squad's stats, the Linked Player (read-only; the Owner changes it in Settings) and a two-step Leave. An Owner's Leave is disabled with its reason. */
export function SquadDetail({ squad }: { squad: AccountSquad }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [isConfirmingLeave, setIsConfirmingLeave] = useState(false)
  const leaveButtonRef = useRef<HTMLButtonElement>(null)
  const leaveReasonId = `leave-reason-${squad.squadId}`
  const linkedRiotId = squad.trackedPlayers.find((trackedPlayer) => trackedPlayer.puuid === squad.linkedPuuid)?.riotId // a removed player reads as not linked
  const stats = [["Players", squad.trackedPlayers.length], ["Members", squad.memberCount], ["Joined", formatJoined(squad.joinedAt)]]

  function run(action: () => Promise<{ ok: true } | { ok: false; error: string }>, onDone: () => void) {
    setError(null)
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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Link href={`/s/${squad.slug}`} className="min-w-0 rounded-md font-display text-xl font-semibold wrap-anywhere outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">{squad.name}</Link>
        <RolePill role={squad.role} />
      </div>
      <dl className="grid grid-cols-3 gap-3">
        {stats.map(([label, value]) => (
          <div key={label} className="rounded-md bg-muted/40 px-3 py-2">
            <dt className="text-[0.6875rem] uppercase tracking-wider text-muted-foreground">{label}</dt>
            <dd className="text-sm font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="text-sm">
        <h3 className="font-medium">Linked Player</h3>
        {linkedRiotId ? (
          <>
            <p className="mt-1"><RiotId riotId={linkedRiotId} /></p>
            <p className="mt-0.5 text-xs text-muted-foreground">Featured first on this Squad&apos;s Home.</p>
          </>
        ) : (
          <p className="mt-1 text-muted-foreground">{squad.role === "owner" ? "Not linked yet." : "Not linked yet. Ask the Owner to link you."}</p>
        )}
        {squad.role === "owner" && (
          <Link href={`/s/${squad.slug}/settings?tab=members`} className="inline-flex items-center rounded-md text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring max-md:min-h-11 md:mt-1">
            Manage links in Settings → Members
          </Link>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
        {squad.role === "owner" ? (
          <>
            <Button size="sm" variant="outline" className={leaveButtonClassName} disabled aria-describedby={leaveReasonId}>Leave {squad.name}</Button>
            <span id={leaveReasonId} className="text-xs text-muted-foreground">Owners can&apos;t leave: transfer ownership or delete the Squad first</span>
          </>
        ) : isConfirmingLeave ? (
          <>
            <Button size="sm" variant="outline" className={cn(leaveButtonClassName, destructiveConfirmClassName)} disabled={isPending} onClick={() => run(() => leaveSquad(squad.slug), () => router.refresh())}>
              Confirm leave {squad.name}
            </Button>
            <Button size="sm" variant="outline" className="max-md:h-11" onClick={() => { setIsConfirmingLeave(false); setError(null); requestAnimationFrame(() => leaveButtonRef.current?.focus()) }}>Cancel</Button>
          </>
        ) : (
          <Button ref={leaveButtonRef} size="sm" variant="outline" className={cn(leaveButtonClassName, destructiveTriggerClassName)} onClick={() => setIsConfirmingLeave(true)}>
            Leave {squad.name}
          </Button>
        )}
      </div>
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </div>
  )
}
