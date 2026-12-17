import Link from "next/link"
import { cn } from "cn"
import { AgentIcon } from "@/components/atoms/agent-icon"
import type { MapDetail as MapDetailData, ProfileMap, WinRecord } from "@/db/profile-maps"
import { formatPercent, formatStat } from "@/lib/format-stat"
import { MatchRow, type MatchRowView } from "./matches-list"
import { winPercentTone } from "./top-maps"

type AgentRecord = WinRecord & { agentId: string; name: string; iconUrl: string | null }
export type MapDetailView = Omit<MapDetailData, "agents"> & { agents: AgentRecord[] }

/** Draws are out of win%. */
const winPercentOf = ({ wins, losses }: WinRecord) => (wins + losses > 0 ? (wins / (wins + losses)) * 100 : null)
const matchesLabel = (count: number) => `${count} ${count === 1 ? "Match" : "Matches"}`
const subheadingClass = "mb-2 font-display text-xs font-medium uppercase tracking-wider text-muted-foreground"

function MapStatsRow({ detail }: { detail: MapDetailView }) {
  const { avgRr, rrMatches, matches } = detail
  const rrTitle = avgRr === null ? "RR not tracked before tracking began" : rrMatches < matches ? `Average over ${rrMatches} of ${matches} Matches with tracked RR` : undefined
  const cells = [
    { label: "K/D", value: formatStat(detail.kd, 2) },
    { label: "ADR", value: formatStat(detail.adr) },
    { label: "HS%", value: formatPercent(detail.hsPercent) },
    { label: "Avg RR", value: avgRr === null ? "–" : `${avgRr > 0 ? "+" : ""}${avgRr.toFixed(1)}`, tone: avgRr === null || avgRr === 0 ? "text-muted-foreground" : avgRr > 0 ? "text-win" : "text-loss", title: rrTitle },
  ]
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {cells.map((cell) => (
        <div key={cell.label} className="rounded-md border border-border bg-card p-3" title={cell.title}>
          <dt className="text-xs uppercase tracking-wide text-muted-foreground">{cell.label}</dt>
          <dd className={cn("mt-1 font-display text-2xl font-bold tabular-nums", cell.tone)}>{cell.value}</dd>
        </div>
      ))}
    </dl>
  )
}

function MapAgentBreakdown({ mapName, agents }: { mapName: string; agents: AgentRecord[] }) {
  return (
    <div>
      <h3 className={subheadingClass}>Agents</h3>
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table aria-label={`Agents on ${mapName}`} className="w-full text-sm tabular-nums">
          <thead className="text-xs uppercase tracking-wide text-muted-foreground">
            <tr className="text-right">
              <th scope="col" className="p-3 text-left font-medium">Agent</th>
              <th scope="col" className="p-3 font-medium">Matches</th>
              <th scope="col" className="p-3 font-medium">Win%</th>
            </tr>
          </thead>
          <tbody>
            {agents.map((agent) => {
              const winPercent = winPercentOf(agent)
              return (
                <tr key={agent.agentId} className="border-t border-border text-right">
                  <td className="p-3 text-left"><span className="flex items-center gap-3"><AgentIcon iconUrl={agent.iconUrl} name={agent.name} size="sm" /><span className="font-medium">{agent.name}</span></span></td>
                  <td className="p-3">{agent.matches}</td>
                  <td className={cn("p-3 font-semibold", winPercentTone(winPercent))}>{formatPercent(winPercent)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function SplitRow({ label, record }: { label: string; record: WinRecord }) {
  const winPercent = winPercentOf(record)
  return (
    <div className="flex items-center gap-3 text-sm tabular-nums">
      <span className="w-12 font-medium">{label}</span>
      <span
        className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
        {...(winPercent === null ? {} : { role: "meter", "aria-label": `${label} win%`, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": Math.round(winPercent), "aria-valuetext": `${winPercent.toFixed(1)}%` })}
      >
        {winPercent !== null && <span className="block h-full bg-primary" style={{ width: `${winPercent}%` }} />}
      </span>
      <span className={cn("w-12 text-right font-semibold", winPercentTone(winPercent))}>{formatPercent(winPercent)}</span>
      <span className="w-16 text-right text-xs text-muted-foreground">{matchesLabel(record.matches)}</span>
    </div>
  )
}

function SquadSoloSplit({ squad, solo }: { squad: WinRecord; solo: WinRecord }) {
  return (
    <div>
      <h3 className={subheadingClass}>Squad vs solo</h3>
      <div className="space-y-3 rounded-lg border border-border bg-card p-3">
        <SplitRow label="Squad" record={squad} />
        <SplitRow label="Solo" record={solo} />
        <p className="text-xs text-muted-foreground">Squad = Party with another Tracked Player.</p>
      </div>
    </div>
  )
}

interface MapDetailProps {
  squadSlug: string
  map: ProfileMap
  detail: MapDetailView
  /** The 5 latest Matches on this map. */
  matches: MatchRowView[]
  query: string
  matchesHref: string
}

/** Maps tab detail for the selected map: stats row, agent breakdown, squad vs solo and recent Matches. */
export function MapDetail({ squadSlug, map, detail, matches, query, matchesHref }: MapDetailProps) {
  return (
    <section aria-label={`${map.name} detail`} className="order-first space-y-6 rounded-lg border border-border bg-muted/30 p-4 sm:order-none sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="font-display text-lg font-semibold uppercase tracking-wider">{map.name}</h2>
        <p className="text-sm tabular-nums text-muted-foreground">{matchesLabel(map.matches)} · {formatPercent(map.winPercent)} Win%</p>
      </div>
      <MapStatsRow detail={detail} />
      <div className="grid gap-6 lg:grid-cols-2">
        <MapAgentBreakdown mapName={map.name} agents={detail.agents} />
        <SquadSoloSplit squad={detail.squad} solo={detail.solo} />
      </div>
      <div>
        <div className="mb-2 flex items-baseline justify-between">
          <h3 className="font-display text-lg font-semibold uppercase tracking-wider">Recent matches</h3>
          <Link href={matchesHref} className="text-sm text-muted-foreground hover:underline">All matches →</Link>
        </div>
        <ul className="space-y-2">{matches.map((match) => <MatchRow key={match.matchId} squadSlug={squadSlug} match={match} query={query} hideMap />)}</ul>
      </div>
    </section>
  )
}
