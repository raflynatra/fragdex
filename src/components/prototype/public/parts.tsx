"use client"

import Link from "next/link"
import { useState, type ReactNode } from "react"
import { Loader2, Plus } from "lucide-react"
import { cn } from "cn"
import { AccountMenu } from "@/components/prototype/shell/parts"
import type { ShellData } from "@/components/prototype/shell/shell-data"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export const publicHref = (params: Record<string, string>) => `/prototype/public?${new URLSearchParams(params)}`

/** Shell A's first row only (same height, brand and padding): no Squad switcher, search, sync or nav. Signed in adds the account menu. */
export function PublicBar({ shell }: { shell: ShellData | null }) {
  return (
    <header className="sticky top-7 z-30 border-b border-border bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 sm:px-6">
        <Link href="/prototype/public" className="rounded-md font-display text-xl font-bold tracking-wider outline-none focus-visible:ring-2 focus-visible:ring-ring">FRAGDEX</Link>
        <div className="ml-auto">{shell ? <AccountMenu data={shell} /> : null}</div>
      </div>
    </header>
  )
}

const errorMessages: Record<string, string> = {
  email_not_verified: "Your provider reports this email as unverified. Verify it there and try again.",
  access_denied: "Sign-in was cancelled. Try again when you're ready.",
  failed: "We couldn't sign you in. Try again.",
}

export function SignInError({ code }: { code: string | null }) {
  if (!code) return null
  return <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{errorMessages[code] ?? errorMessages.failed}</p>
}

export function DiscordIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className="size-5">
      <path d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.74 19.74 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.1 13.1 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.292a.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.1.246.198.373.292a.077.077 0 0 1-.006.127 12.3 12.3 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.84 19.84 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.06.06 0 0 0-.031-.03ZM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.095 2.157 2.42 0 1.333-.956 2.418-2.157 2.418Zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.095 2.157 2.42 0 1.333-.946 2.418-2.157 2.418Z" />
    </svg>
  )
}

function GoogleIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5">
      <path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.67-.22-2.45H12v4.63h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.27-2.09 3.57-5.17 3.57-8.8Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3a7.2 7.2 0 0 1-10.7-3.78H1.4v3.09A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.36 14.31a7.2 7.2 0 0 1 0-4.62V6.6H1.4a12 12 0 0 0 0 10.8l3.96-3.09Z" />
      <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.59 1.8l3.43-3.43A11.5 11.5 0 0 0 12 0 12 12 0 0 0 1.4 6.6l3.96 3.09A7.15 7.15 0 0 1 12 4.75Z" />
    </svg>
  )
}

/** Visual only: a click shows the "Redirecting…" state, nothing is sent. `initialPending` previews it via the URL. */
export function ProviderButtons({ initialPending = null, className }: { initialPending?: string | null; className?: string }) {
  const [pending, setPending] = useState<string | null>(initialPending)
  const providers = [{ key: "discord", label: "Continue with Discord", icon: <DiscordIcon /> }, { key: "google", label: "Continue with Google", icon: <GoogleIcon /> }]
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {providers.map((provider) => (
        <Button key={provider.key} variant="outline" className="h-11 w-full gap-3 text-base" disabled={pending !== null} aria-busy={pending === provider.key} onClick={() => setPending(provider.key)}>
          {pending === provider.key ? <Loader2 className="size-5 animate-spin" aria-hidden /> : provider.icon}
          {pending === provider.key ? "Redirecting…" : provider.label}
        </Button>
      ))}
    </div>
  )
}

/** Visual only: the click shows "Joining…" and nothing is written. */
export function JoinButton({ squadName, initialJoining = false, className }: { squadName: string; initialJoining?: boolean; className?: string }) {
  const [isJoining, setIsJoining] = useState(initialJoining)
  return (
    <Button className={cn("h-11 w-full text-base", className)} disabled={isJoining} aria-busy={isJoining} onClick={() => setIsJoining(true)}>
      {isJoining ? <><Loader2 className="size-5 animate-spin" aria-hidden /> Joining…</> : `Join ${squadName}`}
    </Button>
  )
}

export function RiotIdChips({ riotIds, className }: { riotIds: string[]; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap gap-1.5", className)} aria-label="Tracked Players">
      {riotIds.map((riotId) => <li key={riotId} className="rounded-full border border-border bg-muted/40 px-2.5 py-1 text-xs">{riotId}</li>)}
    </ul>
  )
}

/** Visual only. Mirrors the real form: one name field and a Create Squad button. */
export function CreateSquadMock({ className }: { className?: string }) {
  const [name, setName] = useState("")
  return (
    <form onSubmit={(event) => event.preventDefault()} className={cn("space-y-2", className)}>
      <label htmlFor="proto-squad-name" className="block text-sm font-medium">Squad name</label>
      <div className="flex flex-wrap gap-2">
        <Input id="proto-squad-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Friday Five" className="h-11 min-w-0 flex-1" />
        <Button type="submit" disabled={!name.trim()} className="h-11"><Plus aria-hidden /> Create Squad</Button>
      </div>
    </form>
  )
}

export function Muted({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("text-sm text-muted-foreground", className)}>{children}</p>
}

/** Prototype-only strip: jump between pages and edge states (not part of any variant). */
export function StateStrip({ current }: { current: { v: string; page: string; state: string } }) {
  const groups: { page: string; states: string[] }[] = [
    { page: "welcome", states: ["default"] },
    { page: "landing", states: ["many", "one", "none", "creator"] },
    { page: "sign-in", states: ["default", "invite", "error", "redirecting"] },
    { page: "invite", states: ["valid", "joining", "signed-out", "member", "invalid"] },
  ]
  return (
    <nav aria-label="Prototype pages and states" className="border-b border-dashed border-border bg-muted/30 px-4 py-1.5 text-xs">
      <div className="mx-auto flex max-w-7xl flex-wrap gap-x-5 gap-y-1">
        {groups.map((group) => (
          <span key={group.page} className="flex flex-wrap items-center gap-x-2">
            <span className="font-medium">{group.page}</span>
            {group.states.map((state) => {
              const isCurrent = current.page === group.page && current.state === state
              return <Link key={state} href={publicHref({ v: current.v, page: group.page, state })} aria-current={isCurrent ? "page" : undefined} className={cn("py-1 hover:text-foreground", isCurrent ? "text-primary underline" : "text-muted-foreground")}>{state}</Link>
            })}
          </span>
        ))}
      </div>
    </nav>
  )
}
