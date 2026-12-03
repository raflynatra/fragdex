import Link from "next/link"
import { cn } from "cn"
import { AgentIcon } from "@/components/atoms/agent-icon"
import type { ProfileMatch } from "@/db/profile-matches"
import { carryParams } from "@/lib/act-filter"
import { groupMatchesByDay } from "@/lib/profile-matches"

export interface MatchRowView extends ProfileMatch {
  mapName: string
  mapImageUrl: string | null
  agentName: string
  agentIconUrl: string | null
}

const resultStyle = {
  W: { label: "Victory", stripe: "bg-win", text: "text-win" },
  L: { label: "Defeat", stripe: "bg-loss", text: "text-loss" },
  D: { label: "Draw", stripe: "bg-draw", text: "text-draw" },
} as const

const formatRr = (rrChange: number) => `${rrChange > 0 ? "+" : ""}${rrChange} RR`
const dayFormat = new Intl.DateTimeFormat("en", { weekday: "short", day: "numeric", month: "short", year: "numeric" })

function MatchRow({ match, query }: { match: MatchRowView; query: string }) {
  const style = resultStyle[match.result]
  const params = new URLSearchParams(query.replace(/^\?/, ""))
  return (
    <li className="relative flex items-center gap-3 overflow-hidden rounded-lg border border-border bg-card p-3 pl-4">
      <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1", style.stripe)} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {match.mapImageUrl ? <img src={match.mapImageUrl} alt="" className="h-12 w-20 shrink-0 rounded-md object-cover" /> : <span className="h-12 w-20 shrink-0 rounded-md bg-muted" />}
      <p className="min-w-0 flex-1 font-display font-semibold">
        <Link href={carryParams(`/m/${encodeURIComponent(match.matchId)}`, params)} className="rounded-md outline-none before:absolute before:inset-0 hover:underline focus-visible:ring-2 focus-visible:ring-ring">
          <span className={style.text}>{style.label}</span> <span className="font-mono">{match.roundsWon}-{match.roundsLost}</span>
          <span className="font-normal text-muted-foreground"> · {match.mapName}</span>
        </Link>
      </p>
      <AgentIcon iconUrl={match.agentIconUrl} name={match.agentName} />
      <span className="w-16 text-right font-mono text-xs text-muted-foreground">{match.acs === null ? "—" : `${Math.round(match.acs)} ACS`}</span>
      <span className="w-20 text-right font-mono text-sm" title={match.rrChange === null ? "RR not tracked before tracking began" : undefined}>
        {match.rrChange === null ? "—" : formatRr(match.rrChange)}
      </span>
    </li>
  )
}

/** Matches tab: Matches grouped by local day (Admin PC time zone) with W-L, avg ACS and net RR. */
export function MatchesList({ matches, query }: { matches: MatchRowView[]; query: string }) {
  return (
    <div className="space-y-6">
      {groupMatchesByDay(matches).map((day) => (
        <section key={day.dayStart} aria-label={dayFormat.format(day.dayStart)} className="space-y-2">
          <h2 className="flex flex-wrap gap-x-3 text-sm font-semibold">
            <span>{dayFormat.format(day.dayStart)}</span>
            <span className="font-mono text-muted-foreground">{day.wins}W {day.losses}L</span>
            {day.avgAcs !== null && <span className="font-mono text-muted-foreground">{Math.round(day.avgAcs)} avg ACS</span>}
            <span className="font-mono text-muted-foreground" title={day.netRr === null ? "RR not tracked before tracking began" : undefined}>{day.netRr === null ? "—" : formatRr(day.netRr)}</span>
          </h2>
          <ul className="space-y-2">{day.matches.map((match) => <MatchRow key={match.matchId} match={match} query={query} />)}</ul>
        </section>
      ))}
    </div>
  )
}

/** Overview: the 5 latest Matches with an "All matches" link to the Matches tab. */
export function LatestMatches({ matches, query, matchesHref }: { matches: MatchRowView[]; query: string; matchesHref: string }) {
  return (
    <section aria-labelledby="latest-matches-heading" className="space-y-2">
      <div className="flex items-baseline justify-between">
        <h2 id="latest-matches-heading" className="font-display text-lg font-semibold uppercase tracking-wider">Recent matches</h2>
        <Link href={matchesHref} className="text-sm text-muted-foreground hover:underline">All matches →</Link>
      </div>
      <ul className="space-y-2">{matches.map((match) => <MatchRow key={match.matchId} match={match} query={query} />)}</ul>
    </section>
  )
}
