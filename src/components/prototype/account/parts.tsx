"use client"

import Link from "next/link"
import { useId, useState } from "react"
import { AlertTriangle, Check, LogOut, ShieldAlert } from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { RoleBadge, UserAvatar } from "../shell/parts"
import type { AccountData, AccountSquadRow } from "./data"

/** Visual-only controls: nothing here calls a server action or writes the DB. */
export type PreviewState = "leave" | "delete" | "blocked" | null

const OWNER_LEAVE_HINT = "Transfer ownership or delete the Squad before leaving it"
const selectClassName = "h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
const providerLabels: Record<string, string> = { discord: "Discord", google: "Google" }

export function SquadLink({ squad, className }: { squad: AccountSquadRow; className?: string }) {
  return (
    <Link href={`/s/${squad.slug}`} className={cn("rounded-md font-display text-base font-semibold outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring", className)}>
      {squad.name}{squad.isSample && <span className="font-sans text-xs font-normal text-muted-foreground"> (sample)</span>}
    </Link>
  )
}

/** Sign-in identity: who the User is and how they sign in. Account linking by verified email (story 6) is why more than one provider can show. */
export function IdentityCard({ data, className }: { data: AccountData; className?: string }) {
  const providers = data.providers.length > 0 ? data.providers : ["discord"]
  return (
    <section aria-labelledby="identity-heading" className={cn("rounded-lg border border-border bg-card p-4", className)}>
      <h2 id="identity-heading" className="sr-only">Sign-in identity</h2>
      <div className="flex items-center gap-3">
        <UserAvatar user={data.user} size="lg" />
        <div className="min-w-0">
          <p className="truncate font-display text-lg font-semibold">{data.user.name}</p>
          <p className="truncate text-sm text-muted-foreground" title={data.user.email}>{data.user.email}</p>
        </div>
      </div>
      <dl className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border pt-3 text-sm">
        <dt className="text-muted-foreground">Signed in with</dt>
        <dd className="flex flex-wrap gap-1.5">
          {providers.map((provider) => <span key={provider} className="rounded-full bg-muted px-2 py-0.5 text-xs">{providerLabels[provider] ?? provider}</span>)}
          {data.providers.length === 0 && <span className="text-xs text-muted-foreground">(sample: no provider row locally)</span>}
        </dd>
      </dl>
    </section>
  )
}

function SavedMark({ isSaved }: { isSaved: boolean }) {
  return <span role="status" aria-live="polite" className="inline-flex min-w-12 items-center gap-1 text-xs text-muted-foreground">{isSaved && <><Check className="size-3.5 text-primary" aria-hidden /> Saved</>}</span>
}

/** Linked Player as a native select (saves on change in production; here it only shows "Saved"). */
export function LinkedPlayerSelect({ squad, className, showLabel = true }: { squad: AccountSquadRow; className?: string; showLabel?: boolean }) {
  const [value, setValue] = useState(squad.linkedPuuid ?? "")
  const [isSaved, setIsSaved] = useState(false)
  const selectId = `linked-${squad.slug}-${useId()}`
  return (
    <div className={cn("flex items-center gap-2", className)}>
      {showLabel && <label htmlFor={selectId} className="shrink-0 text-sm">Linked Player</label>}
      <select id={selectId} className={cn(selectClassName, showLabel && "w-auto min-w-40")} value={value} aria-label={showLabel ? undefined : `Linked Player in ${squad.name}`}
        onChange={(event) => { setValue(event.target.value); setIsSaved(true) }}>
        <option value="">None</option>
        {squad.trackedPlayers.map((trackedPlayer) => <option key={trackedPlayer.puuid} value={trackedPlayer.puuid}>{trackedPlayer.riotId}</option>)}
      </select>
      {showLabel && <SavedMark isSaved={isSaved} />}
    </div>
  )
}

/** Linked Player as radio tiles: "which one is you" with the whole list visible and a None option. */
export function LinkedPlayerRadios({ squad }: { squad: AccountSquadRow }) {
  const [value, setValue] = useState(squad.linkedPuuid ?? "")
  const [isSaved, setIsSaved] = useState(false)
  const options = [{ puuid: "", riotId: "None" }, ...squad.trackedPlayers]
  return (
    <fieldset>
      <legend className="flex w-full items-center justify-between gap-2 text-sm font-medium">
        <span>Which Tracked Player are you?</span>
        <SavedMark isSaved={isSaved} />
      </legend>
      <p className="mt-0.5 text-xs text-muted-foreground">Your Linked Player is featured first on this Squad&apos;s Home.</p>
      <div className="mt-2 grid grid-cols-1 gap-2 min-[480px]:grid-cols-2 xl:grid-cols-3">
        {options.map((option) => (
          <label key={option.puuid} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-border bg-card px-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
            <input type="radio" name={`linked-${squad.slug}`} className="sr-only" checked={value === option.puuid} onChange={() => { setValue(option.puuid); setIsSaved(true) }} />
            <span className={cn("min-w-0 flex-1 truncate", option.puuid === "" && "text-muted-foreground")}>{option.riotId}</span>
            {value === option.puuid && <Check className="size-4 shrink-0 text-primary" aria-hidden />}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Two-step Leave. An Owner's Leave is disabled up front with the reason (production only shows the error after the click). */
export function LeaveControl({ squad, start = false, compact = false, className }: { squad: AccountSquadRow; start?: boolean; compact?: boolean; className?: string }) {
  const [step, setStep] = useState<"idle" | "confirm" | "done">(start && squad.role === "member" ? "confirm" : "idle")
  if (squad.role === "owner") {
    return (
      <div className={cn("flex items-center gap-2", className)}>
        <Button size="sm" variant="ghost" disabled aria-describedby={`owner-leave-${squad.slug}`} className="text-muted-foreground">{compact ? "Leave" : `Leave ${squad.name}`}</Button>
        <span id={`owner-leave-${squad.slug}`} className="sr-only">{OWNER_LEAVE_HINT}</span>
        {!compact && <span className="text-xs text-muted-foreground" aria-hidden>Owners can&apos;t leave</span>}
      </div>
    )
  }
  if (step === "done") return <p role="status" className={cn("text-xs text-muted-foreground", className)}>Preview: you would leave {squad.name}.</p>
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      {step === "confirm" ? (
        <>
          <Button size="sm" variant="destructive" onClick={() => setStep("done")}>{compact ? "Confirm" : `Confirm leave ${squad.name}`}</Button>
          <Button size="sm" variant="outline" autoFocus onClick={() => setStep("idle")}>Cancel</Button>
        </>
      ) : (
        <Button size="sm" variant="ghost" className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive" onClick={() => setStep("confirm")}>{compact ? "Leave" : `Leave ${squad.name}`}</Button>
      )}
    </div>
  )
}

/** Delete account with the consequences listed and, when the User owns Squads, the blocker named up front. Confirming only shows the outcome. */
export function DeleteAccountPanel({ ownedSquadNames, start, className }: { ownedSquadNames: string[]; start: PreviewState; className?: string }) {
  const [step, setStep] = useState<"idle" | "confirm" | "result">(start === "blocked" ? "result" : start === "delete" ? "confirm" : "idle")
  const isBlocked = ownedSquadNames.length > 0
  return (
    <section aria-labelledby="danger-heading" className={cn("rounded-lg border border-destructive/40 bg-card p-4", className)}>
      <h2 id="danger-heading" className="flex items-center gap-2 font-display text-lg font-semibold"><ShieldAlert className="size-5 text-destructive" aria-hidden /> Delete account</h2>
      <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-muted-foreground">
        <li>Your sign-in data and every session are removed; all devices sign out.</li>
        <li>You leave every Squad you are a Member of, and your Linked Players go.</li>
        <li>Squads you own must be transferred or deleted first.</li>
      </ul>
      {isBlocked && (
        <p className="mt-3 flex items-start gap-2 rounded-md bg-destructive/10 px-3 py-2 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
          <span>You own {ownedSquadNames.join(", ")}. Transfer ownership or delete {ownedSquadNames.length > 1 ? "them" : "it"} before deleting your account.</span>
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {step === "idle" && <Button variant="ghost" className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive" onClick={() => setStep("confirm")}>Delete account</Button>}
        {step !== "idle" && (
          <>
            <Button size="sm" variant="destructive" onClick={() => setStep("result")}>Confirm delete account</Button>
            <Button size="sm" variant="outline" autoFocus onClick={() => setStep("idle")}>Cancel</Button>
          </>
        )}
      </div>
      {step === "result" && (isBlocked
        ? <p role="alert" className="mt-2 text-xs text-destructive">Transfer ownership or delete your Squads before deleting your account</p>
        : <p role="status" className="mt-2 flex items-center gap-1 text-xs text-muted-foreground"><LogOut className="size-3.5" aria-hidden /> Preview: you would be signed out and sent to /sign-in.</p>)}
    </section>
  )
}

export function EmptySquads() {
  return (
    <div className="rounded-lg border border-border bg-muted/30 p-6 text-sm">
      <p>You are not in a Squad yet</p>
      <p className="mt-1 text-muted-foreground">Ask a friend for an Invite Link to join theirs.</p>
    </div>
  )
}

export { RoleBadge }
