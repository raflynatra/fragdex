"use client"

import Link from "next/link"
import { useState } from "react"
import { AlertTriangle, Check } from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { RoleBadge, UserAvatar } from "../shell/parts"
import { NoToggle, PriorityTable, type Column } from "./table"
import type { AdminData, AdminJobRow, AdminSquadRow, AdminUserRow, KeyStatus } from "./data"

/** Visual-only controls: nothing here calls a server action or writes the DB. */
export type Preview = "confirm" | null

export const Sample = () => <span className="font-sans text-xs font-normal text-muted-foreground"> (sample)</span>

const tone = { good: "bg-primary/15 text-primary", warn: "bg-amber-500/15 text-amber-500", bad: "bg-destructive/15 text-destructive", idle: "bg-muted text-muted-foreground" } as const
export function Pill({ tone: toneKey, children }: { tone: keyof typeof tone; children: React.ReactNode }) {
  return <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium leading-tight", tone[toneKey])}>{children}</span>
}

const keyTone: Record<KeyStatus, keyof typeof tone> = { valid: "good", checking: "warn", invalid: "bad", none: "idle" }
const keyLabel: Record<KeyStatus, string> = { valid: "Valid", checking: "Checking", invalid: "Invalid", none: "No key" }
export const KeyPill = ({ status }: { status: KeyStatus }) => <Pill tone={keyTone[status]}>{keyLabel[status]}</Pill>

const jobTone = { pending: "warn", running: "warn", done: "good", failed: "bad" } as const
export const JobPill = ({ status }: { status: AdminJobRow["status"] }) => <Pill tone={jobTone[status]}>{status[0].toUpperCase() + status.slice(1)}</Pill>

/** Grant/revoke "can create Squads". Revoke asks first (it takes Squad creation away); both only flip local state here. The Operator is always allowed, so no control. */
export function CreatorControl({ user, startConfirm = false, className }: { user: AdminUserRow; startConfirm?: boolean; className?: string }) {
  const [isCreator, setIsCreator] = useState(user.canCreateSquads)
  const [isConfirming, setIsConfirming] = useState(startConfirm && user.canCreateSquads)
  const [isSaved, setIsSaved] = useState(false)
  if (user.isOperator) return <Pill tone="good">Operator, always</Pill>
  const apply = (next: boolean) => { setIsCreator(next); setIsConfirming(false); setIsSaved(true) }
  if (isConfirming) {
    return (
      <span className={cn("inline-flex items-center gap-1.5", className)} role="group" aria-label={`Revoke Squad creation for ${user.name}?`}>
        <Button size="sm" variant="destructive" onClick={() => apply(false)}>Revoke</Button>
        <Button size="sm" variant="ghost" onClick={() => setIsConfirming(false)}>Keep</Button>
      </span>
    )
  }
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <button
        type="button" role="switch" aria-checked={isCreator} aria-label={`Can create Squads: ${user.name}`}
        onClick={() => (isCreator ? setIsConfirming(true) : apply(true))}
        className={cn("relative h-6 w-11 shrink-0 rounded-full border border-border outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", isCreator ? "bg-primary" : "bg-muted")}
      >
        <span className={cn("absolute top-0.5 size-5 rounded-full bg-background transition-all", isCreator ? "left-5" : "left-0.5")} />
      </button>
      <span className="text-xs text-muted-foreground" aria-live="polite">{isSaved ? <><Check className="mr-0.5 inline size-3.5 text-primary" aria-hidden />Saved</> : isCreator ? "Creator" : "Not a Creator"}</span>
    </span>
  )
}

export const UserCell = ({ user }: { user: AdminUserRow }) => (
  <span className="flex min-w-0 items-center gap-2.5">
    <UserAvatar user={{ name: user.name, email: user.email, avatar: null }} size="sm" />
    <span className="min-w-0">
      <span className="block truncate font-display font-semibold">{user.name}{user.isSample && <Sample />}</span>
      <span className="block truncate text-xs text-muted-foreground" title={user.email}>{user.email}</span>
    </span>
  </span>
)

export const SquadChips = ({ squads }: { squads: AdminUserRow["squads"] }) =>
  squads.length === 0 ? <span className="text-muted-foreground">No Squads</span> : (
    <span className="flex flex-wrap gap-x-2 gap-y-0.5">
      {squads.map((squad) => <span key={squad.slug} className="inline-flex items-center gap-1 whitespace-nowrap">{squad.name} <RoleBadge role={squad.role} /></span>)}
    </span>
  )

/** Users in #192 pattern B (priority columns + expand below lg, every column from lg). `confirmFirst` opens the first Creator's Revoke confirm. */
export function UsersTable({ users, confirmFirst = false }: { users: AdminUserRow[]; confirmFirst?: boolean }) {
  const firstCreator = users.find((user) => user.canCreateSquads && !user.isOperator)
  const columns: Column<AdminUserRow>[] = [
    { key: "user", label: "User", priority: 1, cell: (user) => <UserCell user={user} /> },
    { key: "creator", label: "Can create Squads", priority: 1, width: "w-40 sm:w-44", cell: (user) => <NoToggle className="block"><CreatorControl user={user} startConfirm={confirmFirst && user === firstCreator} /></NoToggle> },
    { key: "squads", label: "Squads", priority: 2, width: "w-48 xl:w-72", cell: (user) => <SquadChips squads={user.squads} /> },
    { key: "joined", label: "Signed up", priority: 3, width: "w-28", cell: (user) => user.joined },
  ]
  return <PriorityTable label="Users" columns={columns} rows={users} rowKey={(user) => user.id} />
}

export function SquadsTable({ squads }: { squads: AdminSquadRow[] }) {
  const columns: Column<AdminSquadRow>[] = [
    { key: "squad", label: "Squad", priority: 1, cell: (squad) => <Link href={`/s/${squad.slug}`} className="block truncate rounded-md font-display font-semibold outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">{squad.name}{squad.isSample && <Sample />}</Link> },
    { key: "key", label: "API Key", priority: 1, width: "w-24", cell: (squad) => <KeyPill status={squad.keyStatus} /> },
    { key: "owner", label: "Owner", priority: 2, width: "w-32", cell: (squad) => <span className="block truncate">{squad.owner}</span> },
    { key: "members", label: "Members", priority: 3, width: "w-20", cell: (squad) => squad.members },
    { key: "players", label: "Players", priority: 3, width: "w-16", cell: (squad) => squad.trackedPlayers },
    { key: "created", label: "Created", priority: 3, width: "w-28", cell: (squad) => squad.created },
  ]
  return <PriorityTable label="Squads" columns={columns} rows={squads} rowKey={(squad) => squad.slug} />
}

export function Stat({ label, value, note, tone: toneKey }: { label: string; value: React.ReactNode; note?: string; tone?: "bad" | "warn" }) {
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2.5">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={cn("font-display text-2xl font-semibold tabular-nums", toneKey === "bad" && "text-destructive", toneKey === "warn" && "text-amber-500")}>{value}</p>
      {note && <p className="truncate text-xs text-muted-foreground">{note}</p>}
    </div>
  )
}

export const countOf = (data: AdminData) => ({
  creators: data.users.filter((user) => user.canCreateSquads || user.isOperator).length,
  badKeys: data.squads.filter((squad) => squad.keyStatus === "invalid" || squad.keyStatus === "none").length,
})

/** Attention items: Squads whose key is unusable and failed jobs. Empty means all good. */
export function attentionItems(data: AdminData) {
  return [
    ...data.squads.filter((squad) => squad.keyStatus === "invalid").map((squad) => ({ key: `key-${squad.slug}`, text: `${squad.name}: API Key invalid${squad.keyError ? `, ${squad.keyError}` : ""}` })),
    ...data.squads.filter((squad) => squad.keyStatus === "none").map((squad) => ({ key: `nokey-${squad.slug}`, text: `${squad.name}: no API Key, nothing syncs` })),
    ...(data.health.failed24h > 0 ? [{ key: "failed", text: `${data.health.failed24h} job${data.health.failed24h === 1 ? "" : "s"} failed in the last 24 h` }] : []),
  ]
}

export function AttentionBanner({ data }: { data: AdminData }) {
  const items = attentionItems(data)
  if (items.length === 0) return <p className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm"><Check className="size-4 text-primary" aria-hidden />Everything is healthy: every API Key is valid and no job failed in 24 h.</p>
  return (
    <section aria-label="Needs attention" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5">
      <h2 className="flex items-center gap-2 text-sm font-semibold"><AlertTriangle className="size-4 text-destructive" aria-hidden />Needs attention ({items.length})</h2>
      <ul className="mt-1 list-disc space-y-0.5 pl-6 text-sm">{items.map((item) => <li key={item.key}>{item.text}</li>)}</ul>
    </section>
  )
}

export function JobsList({ jobs }: { jobs: AdminJobRow[] }) {
  if (jobs.length === 0) return <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">No jobs yet.</p>
  return (
    <ul className="divide-y divide-border rounded-lg border border-border bg-card text-sm">
      {jobs.map((job) => (
        <li key={job.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-3 py-2">
          <span className="w-28 shrink-0 font-medium">{job.kind}</span>
          <span className="min-w-0 flex-1 truncate text-muted-foreground">{job.squad}{job.error && <span className="text-destructive"> · {job.error}</span>}</span>
          <JobPill status={job.status} />
          <span className="w-16 shrink-0 text-right text-xs text-muted-foreground">{job.ago}</span>
        </li>
      ))}
    </ul>
  )
}

export function HealthStats({ data, className }: { data: AdminData; className?: string }) {
  const { health } = data
  return (
    <div className={cn("grid grid-cols-2 gap-2", className)}>
      <Stat label="Last sync" value={health.lastSynced} />
      <Stat label="Queue" value={health.pending + health.running} note={`${health.running} running, ${health.pending} pending`} />
      <Stat label="Done, 24 h" value={health.done24h} />
      <Stat label="Failed, 24 h" value={health.failed24h} tone={health.failed24h > 0 ? "bad" : undefined} />
    </div>
  )
}

export const PageTitle = ({ children, note }: { children: React.ReactNode; note: string }) => (
  <div className="mb-4"><h1 className="font-display text-2xl font-semibold uppercase tracking-wider">{children}</h1><p className="text-sm text-muted-foreground">{note}</p></div>
)
export const SectionHeading = ({ children, count }: { children: React.ReactNode; count?: number }) => (
  <h2 className="mb-2 font-display text-lg font-semibold">{children}{count != null && <span className="text-sm font-normal text-muted-foreground"> ({count})</span>}</h2>
)
export const Frame = ({ children }: { children: React.ReactNode }) => <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">{children}</div>
