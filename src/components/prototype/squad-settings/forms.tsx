"use client"

import { useState, type FormEvent, type ReactNode } from "react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { REGIONS, validateRiotIdInput } from "@/lib/tracked-player-input"
import { cn } from "cn"
import type { ApiKeyView, SettingsMember } from "./data"
import { SampleTag } from "./players-table"

// Prototype forms: they validate and show states, but save nothing and call no server action.

const labelClassName = "text-xs font-medium text-muted-foreground"
const touch = "min-h-11 sm:min-h-8"
const inputTouch = "h-11 sm:h-8"
const dangerGhost = "border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"

function Message({ id, error, hint }: { id: string; error: string | null; hint: ReactNode }) {
  return error ? <p id={id} role="alert" className="text-xs text-destructive">{error}</p> : <p id={id} className="text-xs text-muted-foreground">{hint}</p>
}

/** `inline`: Riot ID, Region and the button on one row from md. `stacked`: one column, for a rail. `blocked`: no valid API Key (the spec requires one to add). */
export function AddPlayerForm({ layout, blocked, defaultRegion = "eu" }: { layout: "inline" | "stacked"; blocked: boolean; defaultRegion?: string }) {
  const [riotId, setRiotId] = useState("")
  const [region, setRegion] = useState(defaultRegion)
  const [error, setError] = useState<string | null>(null)
  const [queued, setQueued] = useState<string | null>(null)

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const validated = validateRiotIdInput(riotId)
    if (!validated.ok) { setQueued(null); return setError(validated.error) }
    setQueued(validated.value)
    setRiotId("")
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-label="Add a player" className="space-y-2">
      <fieldset disabled={blocked} className={cn("grid gap-3 disabled:opacity-60", layout === "inline" && "md:grid-cols-[minmax(0,1fr)_12rem_auto] md:items-start")}>
        <div className="space-y-1.5">
          <label htmlFor={`riotid-${layout}`} className={labelClassName}>Riot ID</label>
          <Input id={`riotid-${layout}`} value={riotId} onChange={(event) => { setRiotId(event.target.value); setError(null); setQueued(null) }} placeholder="Name#Tag" autoComplete="off" spellCheck={false}
            aria-invalid={error ? true : undefined} aria-describedby={`riotid-msg-${layout}`} className={inputTouch} />
          <div className="min-h-8"><Message id={`riotid-msg-${layout}`} error={error} hint="Name#Tag, as shown in the Valorant client." /></div>
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`region-${layout}`} className={labelClassName}>Region</label>
          <Select value={region} onValueChange={(next) => next && setRegion(next)} items={REGIONS}>
            <SelectTrigger id={`region-${layout}`} className="h-11 w-full sm:h-8"><SelectValue /></SelectTrigger>
            <SelectContent>{REGIONS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className={cn(layout === "inline" && "md:pt-[1.375rem]")}>
          <Button type="submit" className={cn("w-full", touch)}>Add player</Button>
        </div>
      </fieldset>
      {blocked ? (
        <p role="status" className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs">Adding a player needs a valid API Key. Save one first.</p>
      ) : queued ? (
        <p role="status" className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs">Prototype: would look up {queued} and start a Backfill. Progress shows in the sync chip.</p>
      ) : (
        <p className="text-xs text-muted-foreground">Adding starts a Backfill of this player&apos;s Matches.</p>
      )}
    </form>
  )
}

/** Squad name and URL, each its own mini-form like production. `?`-free slug rule is mocked: lowercase letters, numbers, hyphens; "admin" plays the taken one. */
export function ProfileForms({ name, slug, layout }: { name: string; slug: string; layout: "stacked" | "side-by-side" }) {
  const [draftName, setDraftName] = useState(name)
  const [draftSlug, setDraftSlug] = useState(slug)
  const [nameError, setNameError] = useState<string | null>(null)
  const [slugError, setSlugError] = useState<string | null>(null)
  const [saved, setSaved] = useState("")
  const submitName = (event: FormEvent) => {
    event.preventDefault(); setSaved("")
    if (!draftName.trim()) setNameError("Enter a name for the Squad.")
    else { setNameError(null); setSaved("Squad name saved.") }
  }
  const submitSlug = (event: FormEvent) => {
    event.preventDefault(); setSaved("")
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(draftSlug)) setSlugError("Use lowercase letters, numbers and single hyphens.")
    else if (draftSlug === "admin") setSlugError("That URL is taken.")
    else { setSlugError(null); setSaved("Squad URL saved.") }
  }
  return (
    <div className={cn("grid gap-4", layout === "side-by-side" && "md:grid-cols-2")}>
      <form onSubmit={submitName} noValidate className="space-y-1.5">
        <label htmlFor={`squad-name-${layout}`} className={labelClassName}>Squad name</label>
        <div className="flex gap-2">
          <Input id={`squad-name-${layout}`} value={draftName} onChange={(event) => { setDraftName(event.target.value); setNameError(null); setSaved("") }} autoComplete="off" aria-invalid={nameError ? true : undefined} aria-describedby={`squad-name-msg-${layout}`} className={cn("min-w-0 flex-1", inputTouch)} />
          <Button type="submit" className={touch}>Save<span className="sr-only"> name</span></Button>
        </div>
        <Message id={`squad-name-msg-${layout}`} error={nameError} hint="Shown in the Squad switcher and to every Member." />
      </form>
      <form onSubmit={submitSlug} noValidate className="space-y-1.5">
        <label htmlFor={`squad-slug-${layout}`} className={labelClassName}>Squad URL</label>
        <div className="flex items-center gap-2">
          <span aria-hidden className="font-mono text-sm text-muted-foreground">/s/</span>
          <Input id={`squad-slug-${layout}`} value={draftSlug} onChange={(event) => { setDraftSlug(event.target.value); setSlugError(null); setSaved("") }} autoComplete="off" spellCheck={false} aria-invalid={slugError ? true : undefined} aria-describedby={`squad-slug-msg-${layout}`} className={cn("min-w-0 flex-1 font-mono", inputTouch)} />
          <Button type="submit" className={touch}>Save<span className="sr-only"> URL</span></Button>
        </div>
        <Message id={`squad-slug-msg-${layout}`} error={slugError} hint="The old URL stops working right away." />
      </form>
      <p role="status" className={cn("text-xs text-muted-foreground", !saved && "sr-only", layout === "side-by-side" && "md:col-span-2")}>{saved && `Prototype: ${saved} (not stored)`}</p>
    </div>
  )
}

const keyStatusText = (keyView: ApiKeyView) => (keyView.status === "checking" ? "Checking…" : keyView.status === "valid" ? "Valid" : `Invalid${keyView.lastError ? `: ${keyView.lastError}` : ""}`)

/** Masked saved key + status, replace form, Remove key with an in-place confirm. */
export function ApiKeyCard({ keyView }: { keyView: ApiKeyView | null }) {
  const [draftKey, setDraftKey] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isConfirming, setIsConfirming] = useState(false)
  const [isRemoved, setIsRemoved] = useState(false)
  const [note, setNote] = useState("")
  const activeKey = isRemoved ? null : keyView
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!draftKey.trim()) return setError("Paste your HenrikDev API Key.")
    setDraftKey(""); setError(null); setNote("Prototype: would save the key and check it now. The key is never shown again.")
  }
  return (
    <div className="space-y-3">
      {activeKey ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="font-mono text-sm" aria-label={`Saved key ending in ${activeKey.last4}`}>{"••••••••" + activeKey.last4}</p>
          <p role="status" className={cn("rounded-full px-2 py-0.5 text-xs", activeKey.status === "invalid" ? "bg-destructive/15 text-destructive" : activeKey.status === "valid" ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground")}>{keyStatusText(activeKey)}</p>
          <Button type="button" variant="outline" className={cn("ml-auto", touch, dangerGhost)} onClick={() => setIsConfirming(true)} hidden={isConfirming}>Remove key</Button>
        </div>
      ) : (
        <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">No API Key yet. This Squad can&apos;t sync or add players until you save one.</p>
      )}
      {isConfirming && (
        <div role="alertdialog" aria-label="Remove the API Key?" className="space-y-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm">
          <p><strong>Remove the API Key?</strong> Syncs stop for this Squad unless another Squad&apos;s valid key covers its players.</p>
          <div className="flex gap-2">
            <Button variant="outline" className={touch} onClick={() => setIsConfirming(false)}>Cancel</Button>
            <Button variant="destructive" className={touch} onClick={() => { setIsConfirming(false); setIsRemoved(true) }}>Remove key</Button>
          </div>
        </div>
      )}
      <form onSubmit={submit} noValidate className="space-y-1.5">
        <label htmlFor="api-key-input" className={labelClassName}>{activeKey ? "Replace API Key" : "HenrikDev API Key"}</label>
        <div className="flex gap-2">
          <Input id="api-key-input" type="password" value={draftKey} onChange={(event) => { setDraftKey(event.target.value); setError(null); setNote("") }} autoComplete="off" spellCheck={false}
            aria-invalid={error ? true : undefined} aria-describedby="api-key-msg" className={cn("min-w-0 flex-1", inputTouch)} />
          <Button type="submit" className={touch}>{activeKey ? "Replace" : "Save"}</Button>
        </div>
        {note ? <p id="api-key-msg" role="status" className="text-xs text-muted-foreground">{note}</p> : <Message id="api-key-msg" error={error} hint="Stored encrypted. Only the last four characters are ever shown." />}
      </form>
    </div>
  )
}

export function InviteCard({ inviteUrl }: { inviteUrl: string }) {
  const [status, setStatus] = useState("")
  const [isConfirming, setIsConfirming] = useState(false)
  async function copy() {
    try { await navigator.clipboard.writeText(inviteUrl); setStatus("Invite link copied") } catch { setStatus("Couldn't copy. Select the link and copy it by hand") }
  }
  return (
    <div className="space-y-2">
      <label htmlFor="invite-link" className="text-sm text-muted-foreground">Anyone with this link can join the Squad once signed in.<SampleTag /></label>
      <div className="flex flex-wrap gap-2">
        <Input id="invite-link" readOnly value={inviteUrl} onFocus={(event) => event.currentTarget.select()} className={cn("min-w-0 flex-1 font-mono", inputTouch)} />
        <Button type="button" className={touch} onClick={copy}>Copy link</Button>
        <Button type="button" variant="outline" className={touch} onClick={() => setIsConfirming(true)}>Regenerate</Button>
      </div>
      {isConfirming && (
        <div role="alertdialog" aria-label="Regenerate the Invite Link?" className="flex flex-wrap items-center gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm">
          <p className="min-w-0 flex-1"><strong>Regenerate the link?</strong> The old one stops working at once.</p>
          <Button variant="outline" className={touch} onClick={() => setIsConfirming(false)}>Cancel</Button>
          <Button variant="destructive" className={touch} onClick={() => { setIsConfirming(false); setStatus("New invite link ready. The old one no longer works") }}>Regenerate</Button>
        </div>
      )}
      <p role="status" className="min-h-5 text-sm text-muted-foreground">{status}</p>
    </div>
  )
}

const initialsOf = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((word) => word.charAt(0).toUpperCase()).join("") || "?"

/** Members; Make Owner and Remove confirm in the row. The Owner row has no actions (leaving is blocked until ownership moves). */
export function MembersList({ members, currentUserId }: { members: SettingsMember[]; currentUserId?: string }) {
  const [confirming, setConfirming] = useState<Record<string, "remove" | "transfer" | null>>({})
  const [removedIds, setRemovedIds] = useState<string[]>([])
  return (
    <ul aria-label="Members" className="divide-y divide-border rounded-lg border border-border bg-card">
      {members.filter((member) => !removedIds.includes(member.userId)).map((member) => {
        const pending = confirming[member.userId]
        return (
          <li key={member.userId} className="px-3 py-2.5">
            <div className="flex items-center gap-3">
              <Avatar>
                {member.avatar && <AvatarImage src={member.avatar} alt="" referrerPolicy="no-referrer" />}
                <AvatarFallback>{initialsOf(member.name)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="truncate font-display font-semibold">{member.name}{member.userId === currentUserId && <span className="text-muted-foreground"> (you)</span>}{member.isSample && <SampleTag />}</p>
                <p className="text-xs text-muted-foreground">Joined {member.joinedLabel}</p>
              </div>
              <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs text-primary">{member.role === "owner" ? "Owner" : "Member"}</span>
              {member.role === "member" && !pending && (
                <div className="hidden gap-2 sm:flex">
                  <Button variant="outline" className={touch} onClick={() => setConfirming({ [member.userId]: "transfer" })}>Make Owner</Button>
                  <Button variant="outline" className={cn(touch, dangerGhost)} onClick={() => setConfirming({ [member.userId]: "remove" })}>Remove<span className="sr-only"> {member.name}</span></Button>
                </div>
              )}
            </div>
            {member.role === "member" && !pending && (
              <div className="mt-2 flex gap-2 pl-11 sm:hidden">
                <Button variant="outline" className={touch} onClick={() => setConfirming({ [member.userId]: "transfer" })}>Make Owner</Button>
                <Button variant="outline" className={cn(touch, dangerGhost)} onClick={() => setConfirming({ [member.userId]: "remove" })}>Remove<span className="sr-only"> {member.name}</span></Button>
              </div>
            )}
            {pending && (
              <div role="alertdialog" aria-label={`${pending === "remove" ? "Remove" : "Make Owner"} ${member.name}?`} className="mt-2 flex flex-wrap items-center gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm">
                <p className="min-w-0 flex-1">{pending === "remove" ? <><strong>Remove {member.name}?</strong> They lose access to the Squad.</> : <><strong>Make {member.name} the Owner?</strong> You become a Member.</>}</p>
                <Button variant="outline" className={touch} onClick={() => setConfirming({})}>Cancel</Button>
                <Button variant="destructive" className={touch} onClick={() => { setConfirming({}); if (pending === "remove") setRemovedIds((previous) => [...previous, member.userId]) }}>Confirm</Button>
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** Type-the-name confirm, inline instead of a popover so it stays visible in a screenshot. */
export function DeleteSquadCard({ name }: { name: string }) {
  const [isOpen, setIsOpen] = useState(false)
  const [typedName, setTypedName] = useState("")
  return (
    <div className="rounded-lg border border-destructive/40 bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 flex-1 text-sm text-muted-foreground">Removes the Squad&apos;s members, API Key and invite. Its players follow the normal removal rule: data nobody else tracks is purged after 24 hours.</p>
        {!isOpen && <Button variant="outline" className={cn(touch, dangerGhost)} onClick={() => setIsOpen(true)}>Delete Squad</Button>}
      </div>
      {isOpen && (
        <form onSubmit={(event) => event.preventDefault()} className="mt-3 space-y-2 border-t border-destructive/30 pt-3">
          <label htmlFor="delete-confirm" className="text-sm"><strong>Delete {name}?</strong> This cannot be undone. Type the Squad&apos;s name exactly to confirm.</label>
          <Input id="delete-confirm" autoComplete="off" value={typedName} onChange={(event) => setTypedName(event.target.value)} className={inputTouch} placeholder={name} />
          <div className="flex gap-2">
            <Button type="button" variant="outline" className={touch} onClick={() => { setIsOpen(false); setTypedName("") }}>Cancel</Button>
            <Button type="submit" variant="destructive" className={touch} disabled={typedName !== name}>Delete this Squad</Button>
          </div>
        </form>
      )}
    </div>
  )
}
