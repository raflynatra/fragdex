import Link from "next/link"
import { cn } from "cn"
import type { ProfileTabsData } from "./data"
import { MIN_KILL_OPTIONS, MIN_OPTIONS, TABS, type Tab, type TabQuery } from "./tab-specs"

type Href = (overrides: Record<string, string | null>) => string

const selectClassName = "h-9 min-w-0 rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"

/** Minimal stand-in for the hero (#191 prototypes the real one): Riot ID, count line, and the tab bar with a scroll cue and an underline on the active tab. */
export function PlaceholderHero({ data, tab, href }: { data: ProfileTabsData; tab: Tab; href: Href }) {
  const counts: Record<Tab, number> = { matches: data.matches.length, agents: data.agents.length, maps: data.maps.length, weapons: data.weapons.length, teammates: data.teammates.length }
  return (
    <div>
      <p className="text-xs uppercase tracking-wider text-muted-foreground">Profile · placeholder hero</p>
      <h1 className="font-display text-3xl font-bold">{data.riotId}</h1>
      <div className="relative mt-3 border-b border-border">
        <nav aria-label="Profile tabs" className="-mb-px flex gap-1 overflow-x-auto">
          {TABS.map((tabKey) => (
            <Link key={tabKey} href={href({ tab: tabKey, page: null, result: null, map: null, agent: null, min: null })} aria-current={tabKey === tab ? "page" : undefined}
              className={cn("flex min-h-11 shrink-0 items-center gap-1.5 border-b-2 px-3 text-sm font-medium capitalize outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring", tabKey === tab ? "border-primary text-primary" : "border-transparent text-muted-foreground")}>
              {tabKey}<span className="text-xs tabular-nums text-muted-foreground">{counts[tabKey]}</span>
            </Link>
          ))}
        </nav>
        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-background to-transparent md:hidden" />
      </div>
    </div>
  )
}

/** Plain GET form (no JS): player + the filters that apply to the tab. Hidden fields keep the variant, tab, Mode and Act. */
export function FilterBar({ tab, data, players, query, params }: { tab: Tab; data: ProfileTabsData; players: string[]; query: TabQuery; params: URLSearchParams }) {
  const keep = ["v", "tab", "mode", "act", "table", "h2h"]
  const mapOptions = [...new Map(data.matches.map((match) => [match.mapId ?? "", match.mapName])).entries()].filter(([mapId]) => mapId).sort((left, right) => left[1].localeCompare(right[1]))
  const agentOptions = [...new Map(data.matches.map((match) => [match.agentId ?? "", match.agentName])).entries()].filter(([agentId]) => agentId).sort((left, right) => left[1].localeCompare(right[1]))
  const field = (label: string, control: React.ReactNode) => <label className="flex min-w-0 flex-col gap-1 text-xs text-muted-foreground">{label}{control}</label>
  return (
    <form method="get" className="flex flex-wrap items-end gap-x-3 gap-y-2 rounded-lg border border-border bg-card p-3">
      {keep.flatMap((name) => (params.get(name) ? [<input key={name} type="hidden" name={name} value={params.get(name)!} />] : []))}
      {field("Player", <select name="player" defaultValue={data.riotId.replace("#", "-")} className={selectClassName}>{players.map((riotId) => <option key={riotId} value={riotId.replace("#", "-")}>{riotId}</option>)}</select>)}
      {tab === "matches" && <>
        {field("Result", <select name="result" defaultValue={query.result} className={selectClassName}><option value="">All</option><option value="W">Victory</option><option value="L">Defeat</option><option value="D">Draw</option></select>)}
        {field("Map", <select name="map" defaultValue={query.mapId} className={selectClassName}><option value="">All maps</option>{mapOptions.map(([mapId, name]) => <option key={mapId} value={mapId}>{name}</option>)}</select>)}
        {field("Agent", <select name="agent" defaultValue={query.agentId} className={selectClassName}><option value="">All agents</option>{agentOptions.map(([agentId, name]) => <option key={agentId} value={agentId}>{name}</option>)}</select>)}
      </>}
      {tab !== "matches" && field(tab === "weapons" ? "Min kills" : tab === "teammates" ? "Min Matches together" : "Min Matches", <select name="min" defaultValue={String(query.min)} className={selectClassName}>{(tab === "weapons" ? MIN_KILL_OPTIONS : MIN_OPTIONS).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>)}
      <button type="submit" className="h-9 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">Apply</button>
    </form>
  )
}

/** Prev / next with the visible range; the whole Matches list is 100+ rows, so it pages at 20. */
export function Pagination({ paging, href }: { paging: { page: number; pageCount: number; from: number; to: number }; href: Href }) {
  const linkClassName = "inline-flex min-h-9 items-center rounded-lg border border-border px-3 text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
  const disabledClassName = "inline-flex min-h-9 items-center rounded-lg border border-border px-3 text-sm opacity-40"
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
      {paging.page > 1 ? <Link href={href({ page: String(paging.page - 1) })} className={linkClassName}>← Newer</Link> : <span className={disabledClassName}>← Newer</span>}
      <span className="text-center tabular-nums">{paging.from}–{paging.to} · page {paging.page} of {paging.pageCount}</span>
      {paging.page < paging.pageCount ? <Link href={href({ page: String(paging.page + 1) })} className={linkClassName}>Older →</Link> : <span className={disabledClassName}>Older →</span>}
    </nav>
  )
}
