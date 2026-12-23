import Link from "next/link"
import { AgentIcon } from "@/components/atoms/agent-icon"
import { RankEmblem } from "@/components/atoms/rank-emblem"
import { MIN_LEAD_MATCHES } from "@/components/data-table/data-table"
import { LOW_SAMPLE } from "@/components/data-table/win-percent"
import type { CompareAgentsMaps } from "@/db/compare-agents-maps"
import { duelRows, leadIndexes, statGroups, type DuelValues } from "@/lib/compare"
import { formatPercent } from "@/lib/format-stat"
import { cn } from "cn"

export interface ComparePlayer {
  riotId: string
  profileHref: string
  /** The player card, else the main agent's icon. */
  picture: { name: string; url: string | null } | null
  rank: { name: string; iconUrl: string | null } | null
  values: DuelValues
  topAgents: CompareAgentsMaps["topAgents"]
  maps: CompareAgentsMaps["maps"]
}

const rowLabelClassName = "w-28 px-1.5 py-2 text-left align-middle text-[11px] font-normal uppercase tracking-wider text-muted-foreground sm:w-44 sm:px-3"
const cellClassName = "px-0.5 py-2 align-middle text-[11px] sm:px-3 sm:text-sm"
const matchesOf = (player: ComparePlayer) => player.values.matches ?? 0
const isGreyed = (player: ComparePlayer) => matchesOf(player) < MIN_LEAD_MATCHES

/** The one legend line: what teal means and the 10-Match rule. */
export function CompareLegend() {
  return (
    <p className="text-xs text-muted-foreground">
      <span className="font-medium text-primary">Teal</span> = leads the stat. Players under {MIN_LEAD_MATCHES} Matches are greyed and can&apos;t lead a stat. <span aria-hidden>↓</span> lower is better.
    </p>
  )
}

function GroupRow({ label, hint, columnCount }: { label: string; hint?: string; columnCount: number }) {
  return (
    <tr className="border-t border-border bg-muted/40">
      <th scope="colgroup" colSpan={columnCount} className="px-3 py-2 text-left">
        <span className="font-display text-sm font-semibold uppercase tracking-wider">{label}</span>
        {hint && <span className="ml-2 text-xs font-normal text-muted-foreground max-sm:hidden">{hint}</span>}
      </th>
    </tr>
  )
}

/** Grouped table: one column per player, stat groups, then Top agents and Map win% in the same columns. Leaders are teal; a player under 10 Matches is greyed and never leads. */
export function StatTable({ players, rankLabelPrefix }: { players: ComparePlayer[]; rankLabelPrefix: string | null }) {
  const columnCount = players.length + 1
  const matchCounts = players.map(matchesOf)
  const mapNames = new Map(players.flatMap((player) => player.maps.map((map) => [map.mapId, map.name] as const)))
  const mapMatchTotals = new Map<string, number>()
  for (const map of players.flatMap((player) => player.maps)) mapMatchTotals.set(map.mapId, (mapMatchTotals.get(map.mapId) ?? 0) + map.matches)
  const mapIds = [...mapNames.keys()].sort((first, second) => mapMatchTotals.get(second)! - mapMatchTotals.get(first)! || first.localeCompare(second))
  return (
    <div className="rounded-lg border border-border bg-card">
      <table aria-label="Stat comparison" className="w-full table-fixed text-sm tabular-nums">
        <thead>
          <tr className="align-top">
            <th scope="col" className={cn(rowLabelClassName, "py-3")}>Stat</th>
            {players.map((player) => (
              <th key={player.riotId} scope="col" data-muted={isGreyed(player) || undefined} className={cn(cellClassName, "py-3 text-left align-top font-normal", isGreyed(player) && "text-muted-foreground")}>
                <Link href={player.profileHref} title={player.riotId} aria-label={player.riotId} className="flex min-w-0 items-center gap-1.5 rounded text-sm font-semibold text-foreground outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring max-md:min-h-11">
                  {player.picture && <AgentIcon iconUrl={player.picture.url} name={player.picture.name} size="sm" className="max-sm:hidden" showTitle={false} />}
                  <span className={cn("min-w-0 truncate", isGreyed(player) && "text-muted-foreground")}>{player.riotId.split("#")[0]}</span>
                </Link>
                <p className="mt-1 flex min-w-0 items-center gap-1 text-xs font-normal text-muted-foreground">
                  {player.rank ? (
                    <>
                      <RankEmblem iconUrl={player.rank.iconUrl} name={player.rank.name} size={20} />
                      <span className="min-w-0 truncate max-sm:sr-only">{rankLabelPrefix ? `${rankLabelPrefix} · ` : ""}{player.rank.name}</span>
                    </>
                  ) : <span className="min-w-0 truncate">not ranked yet</span>}
                </p>
                {isGreyed(player) && <p className="mt-1 text-[11px] leading-tight text-muted-foreground"><span className="max-sm:sr-only">under {MIN_LEAD_MATCHES} Matches</span><span aria-hidden className="sm:hidden">&lt;{MIN_LEAD_MATCHES}</span></p>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {statGroups.flatMap((group) => [
            <GroupRow key={group.label} label={group.label} hint={group.hint} columnCount={columnCount} />,
            ...group.keys.map((key) => {
              const row = duelRows.find((candidate) => candidate.key === key)!
              const leaders = leadIndexes(players.map((player) => player.values[key]), matchCounts, MIN_LEAD_MATCHES, row.lowerIsBetter)
              return (
                <tr key={key} className="border-t border-border">
                  <th scope="row" className={rowLabelClassName}>{row.label}{row.lowerIsBetter && <span title="Lower is better" className="ml-1">↓</span>}</th>
                  {players.map((player, index) => (
                    <td key={player.riotId} data-lead={leaders.includes(index) || undefined} data-muted={isGreyed(player) || undefined} className={cn(cellClassName, isGreyed(player) && "text-muted-foreground", leaders.includes(index) && "font-bold text-primary")}>
                      {row.format(player.values[key])}
                      {leaders.includes(index) && <span className="sr-only"> (leads)</span>}
                    </td>
                  ))}
                </tr>
              )
            }),
          ])}
          <GroupRow label="Top agents" columnCount={columnCount} />
          <tr className="border-t border-border align-top">
            <th scope="row" className={cn(rowLabelClassName, "align-top")}>Most played</th>
            {players.map((player) => (
              <td key={player.riotId} data-muted={isGreyed(player) || undefined} className={cn(cellClassName, "align-top", isGreyed(player) && "text-muted-foreground")}>
                {player.topAgents.length === 0 ? "–" : (
                  <ul className="space-y-1.5">
                    {player.topAgents.map((agent) => (
                      <li key={agent.agentId} className="flex min-w-0 items-center gap-1.5 leading-tight">
                        <AgentIcon iconUrl={agent.iconUrl} name={agent.name} size="sm" className="shrink-0 max-sm:hidden" showTitle={false} />
                        <span className="min-w-0">
                          <span className="block truncate">{agent.name}</span>
                          <span className="block text-xs text-muted-foreground">{agent.matches}×</span>
                          <span className="block text-xs text-muted-foreground">{formatPercent(agent.winPercent)}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </td>
            ))}
          </tr>
          <GroupRow label="Map win%" hint={`Matches played in small text; under ${LOW_SAMPLE} is muted`} columnCount={columnCount} />
          {mapIds.map((mapId) => (
            <tr key={mapId} className="border-t border-border">
              <th scope="row" className={rowLabelClassName}>{mapNames.get(mapId)}</th>
              {players.map((player) => {
                const map = player.maps.find((candidate) => candidate.mapId === mapId)
                if (!map) return <td key={player.riotId} className={cn(cellClassName, "text-muted-foreground")}>—</td>
                return (
                  <td key={player.riotId} data-muted={isGreyed(player) || undefined} className={cn(cellClassName, (map.matches < LOW_SAMPLE || isGreyed(player)) && "text-muted-foreground")}>
                    {formatPercent(map.winPercent)} <span className="block text-xs text-muted-foreground sm:inline">{map.matches}×</span>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
