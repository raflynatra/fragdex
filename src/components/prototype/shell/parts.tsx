"use client"

import Link from "next/link"
import { Suspense, useState, type ReactNode } from "react"
import { Check, ChevronsUpDown, LogOut, RefreshCw, Search, Settings, ShieldCheck, UserRound, Plus } from "lucide-react"
import { cn } from "cn"
import { ActSelectControl } from "@/components/layout/act-select-control"
import { ModeSelectControl } from "@/components/layout/mode-select-control"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import type { ShellData } from "./shell-data"

export type NavItem = { key: string; label: string; href: string; isCurrent: boolean }

export const menuItemClassName = "flex min-h-11 items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9"

function initialsOf(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((word) => word.charAt(0).toUpperCase()).join("") || "?"
}

export function Brand({ className }: { className?: string }) {
  return (
    <Link href="/prototype/shell" className={cn("rounded-md font-display text-xl font-bold tracking-wider outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}>
      FRAGDEX
    </Link>
  )
}

export function UserAvatar({ user, size }: { user: ShellData["user"]; size?: "sm" | "default" | "lg" }) {
  return (
    <Avatar size={size}>
      {user.avatar && <AvatarImage src={user.avatar} alt="" referrerPolicy="no-referrer" />}
      <AvatarFallback>{initialsOf(user.name)}</AvatarFallback>
    </Avatar>
  )
}

export function RoleBadge({ role }: { role: "owner" | "member" }) {
  return <span className={cn("rounded-full px-1.5 py-0.5 text-[0.6875rem] font-medium leading-none", role === "owner" ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground")}>{role === "owner" ? "Owner" : "Member"}</span>
}

/** Squad switcher: every Squad the User belongs to with their role, plus the Squad-scoped Settings (Owner) and Create a Squad (Creator). */
export function SquadSwitcher({ data, triggerClassName, side = "bottom", align = "start" }: { data: ShellData; triggerClassName?: string; side?: "bottom" | "top"; align?: "start" | "end" }) {
  const [isOpen, setIsOpen] = useState(false)
  const close = () => setIsOpen(false)
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger aria-label={`Squad: ${data.squad.name}. Switch Squad`} className={cn("flex min-h-11 min-w-0 cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-3 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-muted sm:min-h-9", triggerClassName)}>
        <span className="min-w-0 flex-1 truncate font-display text-base font-semibold">{data.squad.name}</span>
        <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </PopoverTrigger>
      <PopoverContent side={side} align={align} className="w-72 max-w-[calc(100vw-1rem)] gap-1">
        <p className="px-2 pt-1 text-xs text-muted-foreground">Your Squads</p>
        <nav aria-label="Switch Squad" className="flex flex-col">
          {data.squads.map((squad) => (
            <Link key={squad.slug} href={`/s/${squad.slug}`} aria-current={squad.slug === data.squad.slug ? "page" : undefined} onClick={close} className={menuItemClassName}>
              <Check className={cn("size-4 shrink-0", squad.slug === data.squad.slug ? "text-primary" : "invisible")} aria-hidden />
              <span className="min-w-0 flex-1 truncate">{squad.name}{squad.isSample && <span className="text-xs text-muted-foreground"> (sample)</span>}</span>
              <RoleBadge role={squad.role} />
            </Link>
          ))}
        </nav>
        <div className="flex flex-col border-t border-border pt-1">
          {data.squad.role === "owner" && (
            <Link href={`/s/${data.squad.slug}/settings`} onClick={close} className={menuItemClassName}>
              <Settings className="size-4 text-muted-foreground" aria-hidden /> Squad settings
            </Link>
          )}
          {data.isCreator && (
            <Link href="/?create=1" onClick={close} className={menuItemClassName}>
              <Plus className="size-4 text-muted-foreground" aria-hidden /> Create a Squad
            </Link>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}

/** Account-scoped items only: the User, their Linked Player, Account, Admin (Operator), Sign out. Squad items live in the switcher. */
export function AccountMenu({ data, trigger, side = "bottom", align = "end", triggerClassName }: { data: ShellData; trigger?: ReactNode; side?: "bottom" | "top" | "right"; align?: "start" | "end"; triggerClassName?: string }) {
  const [isOpen, setIsOpen] = useState(false)
  const close = () => setIsOpen(false)
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger aria-label="Account menu" className={cn("flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full outline-none ring-2 ring-transparent transition hover:ring-primary focus-visible:ring-ring data-popup-open:ring-primary sm:min-h-9 sm:min-w-9", triggerClassName)}>
        {trigger ?? <UserAvatar user={data.user} />}
      </PopoverTrigger>
      <PopoverContent side={side} align={align} className="w-64 max-w-[calc(100vw-1rem)] gap-1">
        <div className="flex flex-col px-2 py-1.5">
          <span className="truncate font-display font-semibold">{data.user.name}</span>
          <span className="truncate text-xs text-muted-foreground" title={data.user.email}>{data.user.email}</span>
        </div>
        <div className="flex items-center gap-2 border-t border-border px-2 py-1.5 text-sm">
          {data.linkedRiotId ? (
            <>
              <span className="min-w-0 flex-1 truncate font-display font-semibold">{data.linkedRiotId}</span>
              <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs text-primary">You</span>
            </>
          ) : <span className="text-muted-foreground">No Linked Player yet</span>}
        </div>
        <div className="flex flex-col border-t border-border pt-1">
          {data.linkedRiotId && <Link href={data.players.find((player) => player.riotId === data.linkedRiotId)?.href ?? "#"} onClick={close} className={menuItemClassName}><UserRound className="size-4 text-muted-foreground" aria-hidden /> My profile</Link>}
          <Link href="/account" onClick={close} className={menuItemClassName}><Settings className="size-4 text-muted-foreground" aria-hidden /> Account</Link>
          {data.isOperator && <Link href="/admin" onClick={close} className={menuItemClassName}><ShieldCheck className="size-4 text-muted-foreground" aria-hidden /> Admin</Link>}
          <button type="button" onClick={close} className={cn(menuItemClassName, "cursor-pointer text-left")}><LogOut className="size-4 text-muted-foreground" aria-hidden /> Sign out</button>
        </div>
      </PopoverContent>
    </Popover>
  )
}

/** Player search over the Squad's Tracked Players (the audit's "no search"); results go to Profile. */
export function PlayerSearch({ players, label = "Search players", triggerClassName, side = "bottom", align = "end" }: { players: ShellData["players"]; label?: string; triggerClassName?: string; side?: "bottom" | "top"; align?: "start" | "end" }) {
  const [query, setQuery] = useState("")
  const [isOpen, setIsOpen] = useState(false)
  const matching = players.filter((player) => player.riotId.toLowerCase().includes(query.trim().toLowerCase()))
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger aria-label={label} className={cn("flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-border bg-card px-2.5 text-sm text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-muted sm:min-h-9 sm:min-w-9", triggerClassName)}>
        <Search className="size-4 shrink-0" aria-hidden />
        <span className="hidden truncate lg:inline">{label}</span>
      </PopoverTrigger>
      <PopoverContent side={side} align={align} className="w-72 max-w-[calc(100vw-1rem)]">
        <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Riot ID" aria-label="Player name" className="h-9 w-full rounded-md border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        <ul className="flex max-h-64 flex-col overflow-y-auto">
          {matching.map((player) => (
            <li key={player.riotId}><Link href={player.href} onClick={() => setIsOpen(false)} className={menuItemClassName}><span className="truncate">{player.riotId}</span></Link></li>
          ))}
          {matching.length === 0 && <li className="px-2 py-1.5 text-muted-foreground">No Tracked Player matches</li>}
        </ul>
      </PopoverContent>
    </Popover>
  )
}

/** Mode and Act selects with visible labels (the audit: "the selects have no labels"). */
export function Filters({ data, className, labelClassName }: { data: ShellData; className?: string; labelClassName?: string }) {
  const fallback = <span aria-hidden className="block h-7 w-28 rounded-lg border border-input" />
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <label className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
        <span className={labelClassName}>Mode</span>
        <Suspense fallback={fallback}><ModeSelectControl options={data.modes} /></Suspense>
      </label>
      <label className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
        <span className={labelClassName}>Act</span>
        <Suspense fallback={fallback}><ActSelectControl optionsByMode={data.actsByMode} /></Suspense>
      </label>
    </div>
  )
}

export function SyncPill({ sync, className, labelClassName }: { sync: ShellData["sync"]; className?: string; labelClassName?: string }) {
  return (
    <span role="status" className={cn("inline-flex min-h-7 items-center gap-1.5 whitespace-nowrap rounded-full border border-border px-2.5 text-xs text-muted-foreground", className)}>
      <RefreshCw className={cn("size-3", sync.isActive && "animate-spin text-primary")} aria-hidden />
      <span className={labelClassName}>{sync.label}</span>
    </span>
  )
}
