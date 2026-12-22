"use client"

import Link from "next/link"
import { useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Check } from "lucide-react"
import { cn } from "cn"
import { leaveSquad, setLinkedPlayer } from "@/app/actions/account"
import { destructiveConfirmClassName, destructiveTriggerClassName } from "@/components/atoms/destructive-style"
import { RolePill } from "@/components/atoms/pills"
import { Button } from "@/components/ui/button"
import type { AccountSquad } from "@/db/account"

const SERVER_ERROR = "Something went wrong. Try again."
const NONE = ""
const formatJoined = (joinedAt: number) => new Date(joinedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })

/** The detail side of Account: one Squad's stats, the Linked Player tiles (save on change) and a two-step Leave. An Owner's Leave is disabled with its reason. */
export function SquadDetail({ squad }: { squad: AccountSquad }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [isSaved, setIsSaved] = useState(false)
  const [isConfirmingLeave, setIsConfirmingLeave] = useState(false)
  const leaveButtonRef = useRef<HTMLButtonElement>(null)
  const leaveReasonId = `leave-reason-${squad.squadId}`
  const options = [{ puuid: NONE, riotId: "None" }, ...squad.trackedPlayers.map((trackedPlayer) => ({ puuid: trackedPlayer.puuid, riotId: trackedPlayer.riotId }))]
  const stats = [["Players", squad.trackedPlayers.length], ["Members", squad.memberCount], ["Joined", formatJoined(squad.joinedAt)]]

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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Link href={`/s/${squad.slug}`} className="rounded-md font-display text-xl font-semibold outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">{squad.name}</Link>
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
      <fieldset>
        <legend className="flex w-full items-center justify-between gap-2 text-sm font-medium">
          <span>Which Tracked Player are you?</span>
          <span role="status" aria-live="polite" className="inline-flex min-w-12 items-center gap-1 text-xs font-normal text-muted-foreground">{isSaved && <><Check className="size-3.5 text-primary" aria-hidden /> Saved</>}</span>
        </legend>
        <p className="mt-0.5 text-xs text-muted-foreground">Your Linked Player is featured first on this Squad&apos;s Home.</p>
        <div className="mt-2 grid grid-cols-1 gap-2 min-[480px]:grid-cols-2 xl:grid-cols-3">
          {options.map((option) => (
            <label key={option.puuid} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-border bg-card px-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring md:min-h-9">
              <input
                type="radio"
                name={`linked-player-${squad.squadId}`}
                className="sr-only"
                checked={(squad.linkedPuuid ?? NONE) === option.puuid}
                onChange={() => !isPending && run(() => setLinkedPlayer(squad.slug, option.puuid === NONE ? null : option.puuid), () => { setIsSaved(true); router.refresh() })}
              />
              <span className={cn("min-w-0 flex-1 truncate", option.puuid === NONE && "text-muted-foreground")}>{option.riotId}</span>
              {(squad.linkedPuuid ?? NONE) === option.puuid && <Check className="size-4 shrink-0 text-primary" aria-hidden />}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
        {squad.role === "owner" ? (
          <>
            <Button size="sm" variant="outline" className="max-md:h-11" disabled aria-describedby={leaveReasonId}>Leave {squad.name}</Button>
            <span id={leaveReasonId} className="text-xs text-muted-foreground">Owners can&apos;t leave: transfer ownership or delete the Squad first</span>
          </>
        ) : isConfirmingLeave ? (
          <>
            <Button size="sm" variant="outline" className={cn("max-md:h-11", destructiveConfirmClassName)} disabled={isPending} onClick={() => run(() => leaveSquad(squad.slug), () => router.refresh())}>
              Confirm leave {squad.name}
            </Button>
            <Button size="sm" variant="outline" className="max-md:h-11" onClick={() => { setIsConfirmingLeave(false); setError(null); requestAnimationFrame(() => leaveButtonRef.current?.focus()) }}>Cancel</Button>
          </>
        ) : (
          <Button ref={leaveButtonRef} size="sm" variant="outline" className={cn("max-md:h-11", destructiveTriggerClassName)} onClick={() => setIsConfirmingLeave(true)}>
            Leave {squad.name}
          </Button>
        )}
      </div>
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </div>
  )
}
