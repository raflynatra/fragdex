import Link from "next/link"
import { Crown } from "lucide-react"
import { cn } from "cn"
import { AgentIcon } from "@/components/atoms/agent-icon"
import type { ProfileMatch } from "@/db/profile-matches"
import { carryParams, matchHref } from "@/lib/act-filter"
import { currentTimeMs, startOfLocalDay } from "@/lib/directory"
import { groupMatchesByDay } from "@/lib/profile-matches"
import { SectionHeading } from "@/components/atoms/section-heading"

export interface MatchRowView extends ProfileMatch {
  mapName: string
  mapImageUrl: string | null
  agentName: string
  agentIconUrl: string | null
  partyIcons: { puuid: string; name: string; iconUrl: string | null }[]
}

const resultStyle = {
  W: { label: "Victory", stripe: "bg-win", text: "text-win" },
  L: { label: "Defeat", stripe: "bg-loss", text: "text-loss" },
  D: { label: "Draw", stripe: "bg-draw", text: "text-draw" },
} as const

const formatRr = (rrChange: number) => `${rrChange > 0 ? "+" : ""}${rrChange} RR`
const dayFormat = new Intl.DateTimeFormat("en", { weekday: "short", day: "numeric", month: "short" })
const signedColour = (value: number) => (value > 0 ? "text-win" : value < 0 ? "text-loss" : "text-muted-foreground")

/** "TODAY" / "YESTERDAY" for the two latest local days, else "Mon 24 Nov". */
function dayLabel(dayStart: number, nowMs: number): string {
  const todayStart = startOfLocalDay(nowMs)
  const yesterday = new Date(todayStart)
  yesterday.setDate(yesterday.getDate() - 1)
  if (dayStart === todayStart) return "Today"
  if (dayStart === yesterday.getTime()) return "Yesterday"
  return dayFormat.format(dayStart)
}

function StatColumn({ value, label }: { value: string; label: string }) {
  return (
    <div className="hidden w-12 text-center sm:block">
      <p className="font-mono text-sm font-semibold">{value}</p>
      <p className="text-[10px] uppercase text-muted-foreground">{label}</p>
    </div>
  )
}

export function MatchRow({ squadSlug, match, query, hideMap = false }: { squadSlug: string; match: MatchRowView; query: string; hideMap?: boolean }) {
  const style = resultStyle[match.result]
  const params = new URLSearchParams(query.replace(/^\?/, ""))
  return (
    <li className="relative flex items-center gap-3 overflow-hidden rounded-lg border border-border bg-card p-3 pl-4">
      <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1", style.stripe)} />
      {!hideMap && <div className="relative h-12 w-20 shrink-0 overflow-hidden rounded-md bg-muted">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {match.mapImageUrl && <img src={match.mapImageUrl} alt="" className="h-full w-full object-cover" />}
        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-1.5 pb-0.5 pt-3 font-display text-[10px] font-bold uppercase tracking-wider text-white">{match.mapName}</span>
      </div>}
      <AgentIcon iconUrl={match.agentIconUrl} name={match.agentName} />
      <div className="min-w-0 flex-1 font-display font-semibold">
        <Link href={carryParams(matchHref(squadSlug, match.matchId), params)} className="rounded-md uppercase outline-none before:absolute before:inset-0 hover:underline focus-visible:ring-2 focus-visible:ring-ring">
          <span className={style.text}>{style.label}</span>
        </Link>
        <p className="whitespace-nowrap font-mono text-xs font-normal text-muted-foreground">{match.roundsWon} : {match.roundsLost}</p>
      </div>
      <div className="hidden w-32 text-center sm:block" aria-label="Kills, deaths, assists">
        <p className="font-mono text-sm font-semibold">{match.kills} / <span className="text-loss">{match.deaths}</span> / {match.assists}</p>
        <p className="font-mono text-xs text-muted-foreground">{match.deaths > 0 ? (match.kills / match.deaths).toFixed(2) : match.kills.toFixed(2)} K/D</p>
      </div>
      <StatColumn value={match.acs === null ? "—" : String(Math.round(match.acs))} label="ACS" />
      <StatColumn value={match.adr === null ? "—" : String(Math.round(match.adr))} label="ADR" />
      <StatColumn value={match.hsPercent === null ? "—" : `${Math.round(match.hsPercent)}%`} label="HS" />
      <div className="flex w-24 items-center justify-end gap-2">
        {match.isMvp && (
          <span className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-400">
            <Crown aria-hidden className="size-3" />MVP
          </span>
        )}
        {match.partyIcons.length > 0 && (
          <div className="flex -space-x-2">
            {match.partyIcons.map((teammate) => <AgentIcon key={teammate.puuid} iconUrl={teammate.iconUrl} name={teammate.name} size="sm" />)}
          </div>
        )}
      </div>
      <span className={cn("w-20 text-right font-mono text-sm", match.rrChange !== null && signedColour(match.rrChange))} title={match.rrChange === null ? "RR not tracked before tracking began" : undefined}>
        {match.rrChange === null ? "—" : formatRr(match.rrChange)}
      </span>
    </li>
  )
}

/** Matches tab: Matches grouped by local day (Admin PC time zone) with W-L, avg ACS and net RR. */
export function MatchesList({ squadSlug, matches, query }: { squadSlug: string; matches: MatchRowView[]; query: string }) {
  const nowMs = currentTimeMs()
  return (
    <div className="space-y-6">
      {groupMatchesByDay(matches).map((day) => (
        <section key={day.dayStart} aria-label={dayLabel(day.dayStart, nowMs)} className="space-y-2">
          <h2 className="flex flex-wrap items-baseline gap-x-3 text-sm">
            <span className="font-display text-base font-bold uppercase tracking-wider">{dayLabel(day.dayStart, nowMs)}</span>
            <span className="font-mono"><span className="text-win">{day.wins}W</span> <span className="text-loss">{day.losses}L</span></span>
            {day.avgAcs !== null && <span className="font-mono text-muted-foreground">{Math.round(day.avgAcs)} avg ACS</span>}
            <span className={cn("ml-auto font-mono", day.netRr !== null && signedColour(day.netRr))} title={day.netRr === null ? "RR not tracked before tracking began" : undefined}>{day.netRr === null ? "—" : formatRr(day.netRr)}</span>
          </h2>
          <ul className="space-y-2">{day.matches.map((match) => <MatchRow key={match.matchId} squadSlug={squadSlug} match={match} query={query} />)}</ul>
        </section>
      ))}
    </div>
  )
}

/** Overview: the 5 latest Matches with an "All matches" link to the Matches tab. */
export function LatestMatches({ squadSlug, matches, query, matchesHref }: { squadSlug: string; matches: MatchRowView[]; query: string; matchesHref: string }) {
  return (
    <section aria-labelledby="latest-matches-heading" className="space-y-2">
      <div className="flex items-baseline justify-between">
        <SectionHeading as="h2" id="latest-matches-heading">Recent matches</SectionHeading>
        <Link href={matchesHref} className="text-sm text-muted-foreground hover:underline">All matches →</Link>
      </div>
      <ul className="space-y-2">{matches.map((match) => <MatchRow key={match.matchId} squadSlug={squadSlug} match={match} query={query} />)}</ul>
    </section>
  )
}
