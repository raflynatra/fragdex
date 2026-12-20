import Link from "next/link"
import { Crown } from "lucide-react"
import { cn } from "cn"
import { AgentIcon } from "@/components/atoms/agent-icon"
import { ExpandRow, PanelList } from "@/components/data-table/expand-row"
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
const formatPercentWhole = (value: number | null) => (value === null ? "—" : `${Math.round(value)}%`)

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
    <div role="cell" className="w-12 shrink-0 text-center max-lg:hidden">
      <p className="font-mono text-sm font-semibold">{value}</p>
      <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</p>
    </div>
  )
}

/**
 * One Match, the same everywhere a Match is listed (Overview, Matches tab, map detail): map art, result stripe, agent, result with MVP, K/D/A,
 * ACS/ADR/HS, teammates and RR change. From lg all of it shows as a plain row; below lg the row keeps map art, agent, result and K/D/A
 * (RR from sm) and a chevron expands the rest.
 */
export function MatchRow({ squadSlug, match, query, hideMap = false }: { squadSlug: string; match: MatchRowView; query: string; hideMap?: boolean }) {
  const style = resultStyle[match.result]
  const params = new URLSearchParams(query.replace(/^\?/, ""))
  const rrText = match.rrChange === null ? "—" : formatRr(match.rrChange)
  const kdText = match.deaths > 0 ? (match.kills / match.deaths).toFixed(2) : match.kills.toFixed(2)
  const rowLabel = `${style.label} on ${match.mapName}`
  return (
    <li className="relative overflow-hidden rounded-lg border border-border bg-card">
      <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1", style.stripe)} />
      <ExpandRow
        label={rowLabel}
        expandVisibility="lg:hidden"
        summaryClassName="p-3 pl-4"
        summary={<>
          {!hideMap && <div role="cell" className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md bg-muted sm:w-20">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {match.mapImageUrl && <img src={match.mapImageUrl} alt="" className="h-full w-full object-cover" />}
            <span title={match.mapName} className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/80 to-transparent px-1.5 pb-0.5 pt-3 font-display text-[10px] font-bold uppercase tracking-wider text-white max-sm:hidden">{match.mapName}</span>
          </div>}
          <div role="cell" className="shrink-0"><AgentIcon iconUrl={match.agentIconUrl} name={match.agentName} /></div>
          <div role="cell" className="min-w-0 flex-1 font-display font-semibold">
            <div className="flex items-center gap-1.5">
              <Link href={carryParams(matchHref(squadSlug, match.matchId), params)} className="rounded-md uppercase outline-none before:absolute before:inset-0 hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                <span className={style.text}>{style.label}</span>
              </Link>
              {match.isMvp && (
                <span title="MVP" className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-1 py-0.5 text-[10px] font-semibold uppercase text-amber-400">
                  <Crown aria-hidden className="size-3" /><span className="max-sm:sr-only">MVP</span>
                </span>
              )}
            </div>
            {!hideMap && <p className="truncate font-sans text-xs font-normal text-muted-foreground sm:hidden">{match.mapName}</p>}
            <p className="whitespace-nowrap font-mono text-xs font-normal text-muted-foreground">{match.roundsWon} : {match.roundsLost}</p>
          </div>
          <div role="cell" className="w-24 shrink-0 text-center sm:w-32" aria-label="Kills, deaths, assists">
            <p className="whitespace-nowrap font-mono text-xs font-semibold sm:text-sm">{match.kills} / <span className="text-loss">{match.deaths}</span> / {match.assists}</p>
            <p className="whitespace-nowrap font-mono text-xs text-muted-foreground">{kdText} K/D</p>
          </div>
          <StatColumn value={match.acs === null ? "—" : String(Math.round(match.acs))} label="ACS" />
          <StatColumn value={match.adr === null ? "—" : String(Math.round(match.adr))} label="ADR" />
          <StatColumn value={formatPercentWhole(match.hsPercent)} label="HS" />
          <div role="cell" className="flex w-24 shrink-0 items-center justify-end max-lg:hidden">
            {match.partyIcons.length > 0 && (
              <div className="flex -space-x-2">
                {match.partyIcons.map((teammate) => <AgentIcon key={teammate.puuid} iconUrl={teammate.iconUrl} name={teammate.name} size="sm" />)}
              </div>
            )}
          </div>
          <span role="cell" className={cn("w-20 shrink-0 whitespace-nowrap text-right font-mono text-sm max-sm:hidden", match.rrChange !== null && signedColour(match.rrChange))} title={match.rrChange === null ? "RR not tracked before tracking began" : undefined}>{rrText}</span>
        </>}
        panel={<PanelList items={[
          { key: "acs", label: "ACS", value: match.acs === null ? "—" : Math.round(match.acs) },
          { key: "adr", label: "ADR", value: match.adr === null ? "—" : Math.round(match.adr) },
          { key: "hs", label: "HS%", value: formatPercentWhole(match.hsPercent) },
          { key: "rr", label: "RR", value: <span className={match.rrChange === null ? undefined : signedColour(match.rrChange)}>{rrText}</span>, className: "sm:hidden" },
          ...(match.partyIcons.length > 0 ? [{ key: "party", label: "Teammates", value: <span className="flex -space-x-2">{match.partyIcons.map((teammate) => <AgentIcon key={teammate.puuid} iconUrl={teammate.iconUrl} name={teammate.name} size="sm" />)}</span> }] : []),
        ]} />}
      />
    </li>
  )
}

/** Matches tab: one page of Matches grouped by local day (Admin PC time zone) with W-L, avg ACS and net RR of the whole day in the filtered set. */
export function MatchesList({ squadSlug, matches, filteredMatches, query }: { squadSlug: string; matches: MatchRowView[]; filteredMatches: ProfileMatch[]; query: string }) {
  const nowMs = currentTimeMs()
  const wholeDays = new Map(groupMatchesByDay(filteredMatches).map((day) => [day.dayStart, day]))
  return (
    <div className="space-y-6">
      {groupMatchesByDay(matches).map((pageDay) => {
        const day = wholeDays.get(pageDay.dayStart) ?? pageDay
        return (
          <section key={day.dayStart} aria-label={dayLabel(day.dayStart, nowMs)} className="space-y-2">
            <h2 className="flex flex-wrap items-baseline gap-x-3 text-sm">
              <span className="font-display text-base font-bold uppercase tracking-wider">{dayLabel(day.dayStart, nowMs)}</span>
              <span className="font-mono"><span className="text-win">{day.wins}W</span> <span className="text-loss">{day.losses}L</span></span>
              {day.avgAcs !== null && <span className="font-mono text-muted-foreground">{Math.round(day.avgAcs)} avg ACS</span>}
              <span className={cn("ml-auto font-mono", day.netRr !== null && signedColour(day.netRr))} title={day.netRr === null ? "RR not tracked before tracking began" : undefined}>{day.netRr === null ? "—" : formatRr(day.netRr)}</span>
            </h2>
            <ul className="space-y-2">{pageDay.matches.map((match) => <MatchRow key={match.matchId} squadSlug={squadSlug} match={match} query={query} />)}</ul>
          </section>
        )
      })}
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
