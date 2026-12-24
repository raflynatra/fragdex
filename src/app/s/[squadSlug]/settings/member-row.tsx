"use client"

import { RolePill } from "@/components/atoms/pills"
import { useEffect, useRef, useState, useTransition } from "react"
import { cn } from "cn"
import { Check } from "lucide-react"
import { RiotId } from "@/components/atoms/riot-id"
import { removeSquadMember, setMemberLinkedPlayer, transferSquadOwnership } from "@/app/actions/members"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { destructiveConfirmClassName, destructiveTriggerClassName } from "@/components/atoms/destructive-style"

type Member = { userId: string; name: string; avatar: string | null; role: "owner" | "member" }

const NONE = "none"
const initialsOf = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((word) => word.charAt(0).toUpperCase()).join("") || "?"

export function MemberRow({ squadSlug, member, joinedLabel, isYou, linkedPuuid, playerOptions }: {
  squadSlug: string
  member: Member
  joinedLabel: string
  isYou: boolean
  linkedPuuid: string | null
  /** Active Tracked Players nobody else is linked to. */
  playerOptions: { puuid: string; riotId: string }[]
}) {
  const [isPending, startTransition] = useTransition()
  const [confirming, setConfirming] = useState<"remove" | "transfer" | null>(null)
  const [error, setError] = useState("")
  const [isSaved, setIsSaved] = useState(false)
  const transferButtonRef = useRef<HTMLButtonElement>(null)
  const removeButtonRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!isSaved) return
    const timer = setTimeout(() => setIsSaved(false), 4000)
    return () => clearTimeout(timer)
  }, [isSaved])
  const linkOptions = [{ value: NONE, label: "Not linked" }, ...playerOptions.map((trackedPlayer) => ({ value: trackedPlayer.puuid, label: trackedPlayer.riotId }))]

  function cancelConfirm() {
    const openerRef = confirming === "remove" ? removeButtonRef : transferButtonRef
    setConfirming(null)
    requestAnimationFrame(() => openerRef.current?.focus())
  }

  function changeLink(nextValue: string | null) {
    if (!nextValue) return
    setError("")
    setIsSaved(false)
    startTransition(async () => {
      try {
        const result = await setMemberLinkedPlayer(squadSlug, member.userId, nextValue === NONE ? null : nextValue)
        if (result.ok) setIsSaved(true)
        else setError(result.error)
      } catch {
        setError("Something went wrong. Try again.")
      }
    })
  }

  function run(action: typeof removeSquadMember) {
    setError("")
    setIsSaved(false)
    startTransition(async () => {
      try {
        const { ok } = await action(squadSlug, member.userId)
        if (!ok) setError("That didn't work. Reload and try again")
      } catch {
        setError("Couldn't load this. Try again")
      }
      setConfirming(null)
    })
  }

  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      <Avatar>
        {member.avatar && <AvatarImage src={member.avatar} alt="" referrerPolicy="no-referrer" />}
        <AvatarFallback>{initialsOf(member.name)}</AvatarFallback>
      </Avatar>
      <div className="flex min-w-0 flex-1 flex-col">
        <span title={member.name} className="truncate font-semibold">{member.name}{isYou && <span className="text-muted-foreground"> (you)</span>}</span>
        <span className="text-xs text-muted-foreground">Joined {joinedLabel}</span>
      </div>
      <RolePill role={member.role === "owner" ? "owner" : "member"} />
      {/* Below lg the label and "Saved" share a line and the select takes the next one, at full width. */}
      <div className="flex w-full flex-wrap items-center gap-x-2 gap-y-1 lg:w-96 lg:flex-nowrap">
        <span aria-hidden className="shrink-0 text-xs text-muted-foreground">Linked Player</span>
        <Select value={linkedPuuid ?? NONE} onValueChange={changeLink} items={linkOptions} readOnly={isPending}>
          {/* readOnly, not disabled: a disabled trigger drops focus to <body> */}
          <SelectTrigger aria-label={`Linked Player for ${member.name}`} aria-busy={isPending} className="order-last w-full min-w-0 aria-busy:opacity-50 max-md:data-[size=default]:h-11 lg:order-none lg:w-auto lg:flex-1">
            <SelectValue className="min-w-0">
              {(value: string) => (value === NONE ? "Not linked" : <RiotId riotId={linkOptions.find((option) => option.value === value)?.label ?? ""} />)}
            </SelectValue>
          </SelectTrigger>
          {/* Grows past the trigger for long Riot IDs, never past the viewport. */}
          <SelectContent className="w-auto min-w-(--anchor-width) max-w-(--available-width)">
            {linkOptions.map((option) => <SelectItem key={option.value} value={option.value} className="max-md:min-h-11">{option.value === NONE ? option.label : <RiotId riotId={option.label} />}</SelectItem>)}
          </SelectContent>
        </Select>
        <span role="status" aria-live="polite" className="ml-auto inline-flex shrink-0 items-center lg:ml-0 lg:w-14 gap-1 text-xs text-muted-foreground">{isSaved && <><Check className="size-3.5 text-primary" aria-hidden /> Saved</>}</span>
      </div>
      {/* Holds the actions column at lg, so neither the name nor the select moves when the confirm takes its own line. */}
      {(member.role === "owner" || confirming) && <div className="hidden lg:block lg:w-52" />}
      {member.role !== "owner" && (
        confirming ? (
          <div className="flex w-full flex-wrap items-center gap-2 lg:justify-end">
            <span className="min-w-0 text-sm wrap-anywhere">{confirming === "remove" ? `Remove ${member.name}? The group link changes too, so they can't rejoin with it.` : `Make ${member.name} the Owner? You become a Member.`}</span>
            <div className="flex shrink-0 items-center gap-2">
              <Button type="button" variant={confirming === "remove" ? "outline" : "default"} size="sm" className={cn("max-md:h-11", confirming === "remove" && destructiveConfirmClassName)} disabled={isPending} onClick={() => run(confirming === "remove" ? removeSquadMember : transferSquadOwnership)}>Confirm</Button>
              <Button type="button" variant="ghost" size="sm" className="max-md:h-11" autoFocus disabled={isPending} onClick={cancelConfirm}>Cancel</Button>
            </div>
          </div>
        ) : (
          <div className="flex w-full items-center gap-2 sm:w-auto lg:w-52 lg:justify-end">
            <Button ref={transferButtonRef} type="button" variant="outline" size="sm" className="max-md:h-11" onClick={() => setConfirming("transfer")}>Make Owner</Button>
            <Button ref={removeButtonRef} type="button" variant="outline" size="sm" className={cn("max-md:h-11", destructiveTriggerClassName)} onClick={() => setConfirming("remove")}>Remove</Button>
          </div>
        )
      )}
      {error && <p role="alert" className="w-full text-sm text-destructive">{error}</p>}
    </li>
  )
}
