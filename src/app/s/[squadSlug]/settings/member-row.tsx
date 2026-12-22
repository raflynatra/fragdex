"use client"

import { RolePill } from "@/components/atoms/pills"
import { useEffect, useState, useTransition } from "react"
import { cn } from "cn"
import { Check } from "lucide-react"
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
  useEffect(() => {
    if (!isSaved) return
    const timer = setTimeout(() => setIsSaved(false), 4000)
    return () => clearTimeout(timer)
  }, [isSaved])
  const linkOptions = [{ value: NONE, label: "Not linked" }, ...playerOptions.map((trackedPlayer) => ({ value: trackedPlayer.puuid, label: trackedPlayer.riotId }))]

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
        <span className="truncate font-semibold">{member.name}{isYou && <span className="text-muted-foreground"> (you)</span>}</span>
        <span className="text-xs text-muted-foreground">Joined {joinedLabel}</span>
      </div>
      <RolePill role={member.role === "owner" ? "owner" : "member"} />
      <div className="flex w-full items-center gap-2 lg:w-96">
        <span aria-hidden className="shrink-0 text-xs text-muted-foreground">Linked Player</span>
        <Select value={linkedPuuid ?? NONE} onValueChange={changeLink} items={linkOptions} readOnly={isPending}>
          {/* readOnly, not disabled: a disabled trigger drops focus to <body> */}
          <SelectTrigger aria-label={`Linked Player for ${member.name}`} aria-busy={isPending} className="min-w-0 flex-1 aria-busy:opacity-50 max-md:data-[size=default]:h-11">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {linkOptions.map((option) => <SelectItem key={option.value} value={option.value} className="max-md:min-h-11">{option.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <span role="status" aria-live="polite" className="inline-flex w-14 shrink-0 items-center gap-1 text-xs text-muted-foreground">{isSaved && <><Check className="size-3.5 text-primary" aria-hidden /> Saved</>}</span>
      </div>
      {member.role === "owner" ? <div className="hidden lg:block lg:w-52" /> : (
        confirming ? (
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <span className="text-sm">{confirming === "remove" ? `Remove ${member.name}?` : `Make ${member.name} the Owner? You become a Member.`}</span>
            <Button type="button" variant={confirming === "remove" ? "outline" : "default"} size="sm" className={cn("max-md:h-11", confirming === "remove" && destructiveConfirmClassName)} disabled={isPending} onClick={() => run(confirming === "remove" ? removeSquadMember : transferSquadOwnership)}>Confirm</Button>
            <Button type="button" variant="ghost" size="sm" className="max-md:h-11" disabled={isPending} onClick={() => setConfirming(null)}>Cancel</Button>
          </div>
        ) : (
          <div className="flex w-full items-center gap-2 sm:w-auto lg:w-52 lg:justify-end">
            <Button type="button" variant="outline" size="sm" className="max-md:h-11" onClick={() => setConfirming("transfer")}>Make Owner</Button>
            <Button type="button" variant="outline" size="sm" className={cn("max-md:h-11", destructiveTriggerClassName)} onClick={() => setConfirming("remove")}>Remove</Button>
          </div>
        )
      )}
      {error && <p role="alert" className="w-full text-sm text-destructive">{error}</p>}
    </li>
  )
}
