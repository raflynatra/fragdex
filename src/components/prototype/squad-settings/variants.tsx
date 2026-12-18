import Link from "next/link"
import { Check, KeyRound, ShieldAlert, Users } from "lucide-react"
import { cn } from "cn"
import type { ReactNode } from "react"
import { AddPlayerForm, ApiKeyCard, DeleteSquadCard, InviteCard, MembersList, ProfileForms } from "./forms"
import { PlayersTable } from "./players-table"
import type { SettingsData } from "./data"

const headingClassName = "font-display text-xl font-semibold uppercase tracking-wider"

function Section({ id, title, hint, tone, className, children }: { id: string; title: string; hint?: string; tone?: "danger"; className?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className={cn("scroll-mt-40 space-y-3", className)}>
      <div>
        <h2 id={`${id}-heading`} className={cn(headingClassName, tone === "danger" && "text-destructive")}>{title}</h2>
        {hint && <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  )
}

const Card = ({ children, className }: { children: ReactNode; className?: string }) => <div className={cn("rounded-lg border border-border bg-card p-4", className)}>{children}</div>
const isKeyValid = (data: SettingsData) => data.apiKey?.status === "valid"
const PageTitle = ({ data, children }: { data: SettingsData; children?: ReactNode }) => (
  <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
    <div>
      <h1 className="font-display text-3xl font-bold uppercase tracking-wider">Settings</h1>
      <p className="text-sm text-muted-foreground">{data.squadName} · Owner only</p>
    </div>
    {children}
  </div>
)
const Shell = ({ children }: { children: ReactNode }) => <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6">{children}</main>

/** A · One long page, sections in the order an Owner needs them. Players first (the daily job); the add form is a toolbar above the list, not a column beside it. */
export function SettingsA({ data }: { data: SettingsData }) {
  const jumps = [["players", "Players"], ["members", "Members & invite"], ["api-key", "API Key"], ["squad", "Squad"], ["danger", "Danger zone"]]
  return (
    <Shell>
      <PageTitle data={data} />
      <nav aria-label="On this page" className="flex flex-wrap gap-2">
        {jumps.map(([id, label]) => <a key={id} href={`#${id}`} className="inline-flex min-h-11 items-center rounded-full border border-border px-3 text-sm hover:bg-accent sm:min-h-8">{label}</a>)}
      </nav>
      <Section id="players" title="Players" hint={`${data.players.filter((player) => player.status !== "error").length} on this Squad. Adding starts a Backfill; removing can be undone for 24 hours.`}>
        <Card><AddPlayerForm layout="inline" blocked={!isKeyValid(data)} /></Card>
        <PlayersTable players={data.players} />
      </Section>
      <div className="grid gap-8 lg:grid-cols-2">
        <Section id="members" title="Members & invite"><Card><InviteCard inviteUrl={data.inviteUrl} /></Card><MembersList members={data.members} /></Section>
        <div className="space-y-8">
          <Section id="api-key" title="API Key" hint="Your own HenrikDev key; this Squad syncs with your rate limit."><Card><ApiKeyCard keyView={data.apiKey} /></Card></Section>
          <Section id="squad" title="Squad"><Card><ProfileForms name={data.squadName} slug={data.squadSlug} layout="stacked" /></Card></Section>
        </div>
      </div>
      <Section id="danger" title="Danger zone" tone="danger"><DeleteSquadCard name={data.squadName} /></Section>
    </Shell>
  )
}

const tabs = [["players", "Players"], ["members", "Members & invite"], ["api-key", "API Key"], ["squad", "Squad"]] as const

/** B · Tabs: a left rail at lg, pills on small screens; one concern per screen so each stays short. Delete Squad sits on the Squad tab behind its own heading. `?tab=` picks. */
export function SettingsB({ data, tab, tabHref }: { data: SettingsData; tab: string; tabHref: (key: string) => string }) {
  const current = tabs.find(([key]) => key === tab)?.[0] ?? "players"
  return (
    <Shell>
      <PageTitle data={data} />
      <div className="grid gap-6 lg:grid-cols-[14rem_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="flex flex-wrap gap-2 lg:sticky lg:top-40 lg:flex-col lg:gap-1 lg:self-start">
          {tabs.map(([key, label]) => (
            <Link key={key} href={tabHref(key)} aria-current={key === current ? "page" : undefined} replace scroll={false}
              className={cn("flex min-h-11 items-center rounded-full border px-4 text-sm font-medium lg:min-h-10 lg:rounded-md lg:border-0 lg:px-3", key === current ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-accent")}>
              {label}
            </Link>
          ))}
        </nav>
        <div className="min-w-0 space-y-4">
          {current === "players" && (
            <Section id="players" title="Players" hint="Add by Riot ID, remove with a 24 hour Undo.">
              <Card className="bg-muted/30"><AddPlayerForm layout="inline" blocked={!isKeyValid(data)} /></Card>
              <PlayersTable players={data.players} />
            </Section>
          )}
          {current === "members" && (
            <Section id="members" title="Members & invite"><Card><InviteCard inviteUrl={data.inviteUrl} /></Card><MembersList members={data.members} /></Section>
          )}
          {current === "api-key" && (
            <Section id="api-key" title="API Key" hint="Your own HenrikDev key; this Squad syncs with your rate limit."><Card className="max-w-xl"><ApiKeyCard keyView={data.apiKey} /></Card></Section>
          )}
          {current === "squad" && (
            <>
              <Section id="squad" title="Squad"><Card><ProfileForms name={data.squadName} slug={data.squadSlug} layout="side-by-side" /></Card></Section>
              <Section id="danger" title="Danger zone" tone="danger" className="pt-4"><DeleteSquadCard name={data.squadName} /></Section>
            </>
          )}
        </div>
      </div>
    </Shell>
  )
}

function Step({ done, icon, title, detail, href }: { done: boolean; icon: ReactNode; title: string; detail: string; href: string }) {
  return (
    <a href={href} className="flex min-h-11 items-center gap-3 rounded-lg border border-border bg-card px-3 py-2.5 hover:bg-accent/40">
      <span className={cn("grid size-8 shrink-0 place-items-center rounded-full", done ? "bg-primary/15 text-primary" : "bg-amber-500/15 text-amber-500")}>{done ? <Check aria-hidden className="size-4" /> : icon}</span>
      <span className="min-w-0"><span className="block text-sm font-medium">{title}</span><span className="block truncate text-xs text-muted-foreground">{detail}</span></span>
    </a>
  )
}

/** C · Overview: a status strip (key, players, members) answers "is the Squad healthy?" first; Players is the main column, key, invite and Members sit in a rail. */
export function SettingsC({ data }: { data: SettingsData }) {
  const trackedCount = data.players.filter((player) => ["active", "backfilling", "queued"].includes(player.status)).length
  const syncingCount = data.players.filter((player) => player.status === "backfilling" || player.status === "queued").length
  const keyDetail = data.apiKey ? `••••${data.apiKey.last4} · ${data.apiKey.status === "valid" ? "Valid" : data.apiKey.status === "checking" ? "Checking…" : "Invalid"}` : "Not saved yet. Syncs and adds are paused"
  return (
    <Shell>
      <PageTitle data={data} />
      <div className="grid gap-2 md:grid-cols-3">
        <Step done={isKeyValid(data)} icon={<KeyRound aria-hidden className="size-4" />} title="API Key" detail={keyDetail} href="#api-key" />
        <Step done={trackedCount > 0} icon={<ShieldAlert aria-hidden className="size-4" />} title={`${trackedCount} Tracked Players`} detail={syncingCount ? `${syncingCount} still backfilling` : "All synced"} href="#players" />
        <Step done={data.members.length > 1} icon={<Users aria-hidden className="size-4" />} title={`${data.members.length} Members`} detail="Invite link is on" href="#members" />
      </div>
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Section id="players" title="Players">
          <Card className="bg-muted/30"><AddPlayerForm layout="inline" blocked={!isKeyValid(data)} /></Card>
          <PlayersTable players={data.players} />
        </Section>
        <div className="space-y-8">
          <Section id="api-key" title="API Key"><Card><ApiKeyCard keyView={data.apiKey} /></Card></Section>
          <Section id="members" title="Members & invite"><Card><InviteCard inviteUrl={data.inviteUrl} /></Card><MembersList members={data.members} /></Section>
        </div>
      </div>
      <div className="grid gap-8 border-t border-border pt-6 lg:grid-cols-2">
        <Section id="squad" title="Squad"><Card><ProfileForms name={data.squadName} slug={data.squadSlug} layout="stacked" /></Card></Section>
        <Section id="danger" title="Danger zone" tone="danger"><DeleteSquadCard name={data.squadName} /></Section>
      </div>
    </Shell>
  )
}

/** What a Member gets: Settings is Owner-only, so the route is a not-found (spec user story 52) and the Settings menu item is gone. */
export function MemberNotFound() {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col items-center justify-center gap-2 px-4 py-24 text-center">
      <p className="font-display text-5xl font-bold text-muted-foreground">404</p>
      <h1 className="font-display text-xl font-semibold uppercase tracking-wider">Page not found</h1>
      <p className="max-w-sm text-sm text-muted-foreground">Squad Settings are for the Owner. A Member gets the same page as a stranger would, and the menu has no Settings item.</p>
    </main>
  )
}
