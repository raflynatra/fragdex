"use client"

import { useEffect, useRef, useState, useTransition } from "react"
import { cn } from "cn"
import { createPlayerInviteLink, revokePlayerInviteLink } from "@/app/actions/members"
import { destructiveConfirmClassName, destructiveTriggerClassName } from "@/components/atoms/destructive-style"
import { RiotId } from "@/components/atoms/riot-id"
import { SectionHeading } from "@/components/atoms/section-heading"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

type InvitablePlayer = { puuid: string; riotId: string; inviteUrl: string | null }
/** `puuid` is the row the message belongs to; null (or a row that is gone) shows it under the Create row. */
type Feedback = { puuid: string | null; status?: string; error?: string }

/** The status line stays mounted so screen readers announce what appears in it; empty, it takes no room. */
function FeedbackMessage({ feedback, className }: { feedback: Feedback | null; className?: string }) {
  return (
    <>
      <p role="status" className={cn("text-sm wrap-anywhere text-muted-foreground empty:sr-only", className)}>{feedback?.status}</p>
      {feedback?.error && <p role="alert" className={cn("text-sm text-destructive", className)}>{feedback.error}</p>}
    </>
  )
}

/** `players`: active Tracked Players nobody is linked to; those with an `inviteUrl` have an unused personal link. */
export function PlayerInviteControls({ squadSlug, players, hasTrackedPlayers }: { squadSlug: string; players: InvitablePlayer[]; hasTrackedPlayers: boolean }) {
  const [isPending, startTransition] = useTransition()
  const [pickedPuuid, setPickedPuuid] = useState<string | null>(null)
  const [confirmingPuuid, setConfirmingPuuid] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const selectRef = useRef<HTMLButtonElement>(null)
  const noPlayersRef = useRef<HTMLParagraphElement>(null) // stands in for the select when nobody is left to pick
  const shouldFocusPickerRef = useRef(false)
  const revokeButtonRefs = useRef(new Map<string, HTMLButtonElement>())
  const pickedPlayer = players.find((player) => player.puuid === pickedPuuid)
  const linkedPlayers = players.filter((player) => player.inviteUrl)
  const isInRow = linkedPlayers.some((player) => player.puuid === feedback?.puuid)
  const selectItems = players.map((player) => ({ value: player.puuid, label: player.riotId }))

  // After the refreshed list is on screen: a used link's row, or the whole select, may be gone by then.
  useEffect(() => {
    if (isPending || !shouldFocusPickerRef.current) return
    shouldFocusPickerRef.current = false
    ;(selectRef.current ?? noPlayersRef.current)?.focus()
  }, [isPending])

  function run(action: typeof createPlayerInviteLink, puuid: string, success: Feedback, failureRowPuuid: string | null) {
    if (isPending) return
    setFeedback(null)
    startTransition(async () => {
      let outcome = success
      try {
        const result = await action(squadSlug, puuid)
        if (!result.ok) outcome = { puuid: failureRowPuuid, error: result.error }
      } catch {
        outcome = { puuid: failureRowPuuid, error: "Something went wrong. Try again." }
      }
      startTransition(() => setFeedback(outcome)) // lands with the refreshed list, so the message is never shown in a row that is about to go
      setConfirmingPuuid(null)
    })
  }

  async function copyLink(player: InvitablePlayer) {
    setFeedback(null)
    try {
      await navigator.clipboard.writeText(player.inviteUrl ?? "")
      setFeedback({ puuid: player.puuid, status: `Personal link for ${player.riotId} copied` })
    } catch {
      setFeedback({ puuid: player.puuid, error: "Couldn't copy. Select the link and copy it by hand" })
    }
  }

  function cancelRevoke(puuid: string) {
    setConfirmingPuuid(null)
    requestAnimationFrame(() => revokeButtonRefs.current.get(puuid)?.focus())
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <SectionHeading as="h3">Personal links</SectionHeading>
        <p className="text-sm text-muted-foreground">Joins one person and links them to their player, once. Send it privately, not to a group chat.</p>
      </div>
      {players.length === 0 ? (
        <p ref={noPlayersRef} tabIndex={-1} className="text-sm text-muted-foreground">
          {hasTrackedPlayers ? "Every Tracked Player is already linked to someone." : "No Tracked Players yet. Add one under Tracked Players."}
        </p>
      ) : (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Select value={pickedPlayer?.puuid ?? null} onValueChange={setPickedPuuid} items={selectItems}>
            <SelectTrigger ref={selectRef} aria-label="Player for a personal link" className="w-full min-w-0 max-md:data-[size=default]:h-11 sm:w-80">
              <SelectValue className="min-w-0">
                {(value: string | null) => (value ? <RiotId riotId={pickedPlayer?.riotId ?? ""} /> : <span className="text-muted-foreground">Pick a player</span>)}
              </SelectValue>
            </SelectTrigger>
            <SelectContent className="w-auto min-w-(--anchor-width) max-w-(--available-width)">
              {players.map((player) => <SelectItem key={player.puuid} value={player.puuid} className="max-md:min-h-11"><RiotId riotId={player.riotId} /></SelectItem>)}
            </SelectContent>
          </Select>
          {/* aria-disabled, not disabled: a disabled button drops focus to <body> */}
          <Button
            type="button"
            variant={pickedPlayer?.inviteUrl ? "outline" : "default"} // replacing kills a link that may already be sent
            className="aria-disabled:opacity-50 max-md:h-11"
            aria-disabled={!pickedPlayer || isPending}
            onClick={() => pickedPlayer && run(createPlayerInviteLink, pickedPlayer.puuid, { puuid: null, status: pickedPlayer.inviteUrl ? `New link for ${pickedPlayer.riotId}. The old one no longer works` : `Link for ${pickedPlayer.riotId} ready. Copy it below` }, null)}
          >
            {pickedPlayer?.inviteUrl ? "Replace link" : "Create link"}
          </Button>
        </div>
      )}
      <FeedbackMessage feedback={isInRow ? null : feedback} />
      {linkedPlayers.length > 0 && (
        <ul aria-label="Unused personal links" className="flex flex-col divide-y divide-border rounded-lg border border-border">
          {linkedPlayers.map((player) => (
            <li key={player.puuid} className="flex flex-col gap-2 px-4 py-3">
              <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
                {/* A fixed column at lg, wide enough for the longest Riot ID, so the rows line up; below lg a long one wraps instead of truncating. */}
                <RiotId riotId={player.riotId} className="max-lg:flex-wrap max-lg:*:aria-hidden:whitespace-normal max-lg:*:aria-hidden:wrap-anywhere lg:w-90 lg:shrink-0" />
                <Input readOnly value={player.inviteUrl!} aria-label={`Personal link for ${player.riotId}`} className="min-w-0 font-mono max-md:h-11 lg:flex-1" onFocus={(event) => event.currentTarget.select()} />
                {confirmingPuuid === player.puuid ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm">Revoke this link?</span>
                    <Button type="button" variant="outline" size="sm" className={cn("max-md:h-11", destructiveConfirmClassName)} aria-disabled={isPending} onClick={() => { shouldFocusPickerRef.current = true; run(revokePlayerInviteLink, player.puuid, { puuid: null, status: `Link for ${player.riotId} revoked` }, player.puuid) }}>Confirm</Button>
                    <Button type="button" variant="ghost" size="sm" className="max-md:h-11" autoFocus onClick={() => cancelRevoke(player.puuid)}>Cancel</Button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" size="sm" className="max-md:h-11" onClick={() => copyLink(player)}>Copy<span className="sr-only"> link for {player.riotId}</span></Button>
                    <Button
                      ref={(button: HTMLButtonElement | null) => { if (button) revokeButtonRefs.current.set(player.puuid, button) }}
                      type="button" variant="outline" size="sm" className={cn("max-md:h-11", destructiveTriggerClassName)} onClick={() => setConfirmingPuuid(player.puuid)}
                    >
                      Revoke<span className="sr-only"> link for {player.riotId}</span>
                    </Button>
                  </div>
                )}
              </div>
              <FeedbackMessage feedback={feedback?.puuid === player.puuid ? feedback : null} className="lg:text-right" />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
