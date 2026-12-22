"use client"

import { RolePill } from "@/components/atoms/pills"
import { useState, useTransition } from "react"
import { removeSquadMember, transferSquadOwnership } from "@/app/actions/members"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { destructiveConfirmClassName, destructiveTriggerClassName } from "@/components/atoms/destructive-style"

type Member = { userId: string; name: string; avatar: string | null; role: "owner" | "member" }

const initialsOf = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((word) => word.charAt(0).toUpperCase()).join("") || "?"

export function MemberRow({ squadSlug, member, joinedLabel, isYou }: { squadSlug: string; member: Member; joinedLabel: string; isYou: boolean }) {
  const [isPending, startTransition] = useTransition()
  const [confirming, setConfirming] = useState<"remove" | "transfer" | null>(null)
  const [error, setError] = useState("")

  function run(action: typeof removeSquadMember) {
    setError("")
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
      {member.role === "member" && (
        confirming ? (
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <span className="text-sm">{confirming === "remove" ? `Remove ${member.name}?` : `Make ${member.name} the Owner? You become a Member.`}</span>
            <Button type="button" variant={confirming === "remove" ? "outline" : "default"} size="sm" className={confirming === "remove" ? destructiveConfirmClassName : undefined} disabled={isPending} onClick={() => run(confirming === "remove" ? removeSquadMember : transferSquadOwnership)}>Confirm</Button>
            <Button type="button" variant="ghost" size="sm" disabled={isPending} onClick={() => setConfirming(null)}>Cancel</Button>
          </div>
        ) : (
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <Button type="button" variant="outline" size="sm" onClick={() => setConfirming("transfer")}>Make Owner</Button>
            <Button type="button" variant="outline" size="sm" className={destructiveTriggerClassName} onClick={() => setConfirming("remove")}>Remove</Button>
          </div>
        )
      )}
      {error && <p role="alert" className="w-full text-sm text-destructive">{error}</p>}
    </li>
  )
}
