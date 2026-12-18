import { AgentIcon } from "@/components/atoms/agent-icon"
import { formatPercent } from "@/lib/format-stat"
import { cn } from "cn"
import type { CompareData, PrototypePlayer } from "./load"
import { AddPlayer, duelRowOf, isThin, leadersOf, Legend, MIN_PAIR_SAMPLE, PairsTable, PlayerHead, statGroups } from "./parts"

const MAP_ROWS = 6
const labelCell = "sticky left-0 z-10 w-[4.5rem] bg-card px-3 py-2 text-left text-xs font-normal uppercase tracking-wide text-muted-foreground sm:w-40 sm:text-sm sm:normal-case sm:tracking-normal"

/** A · One grouped table: player columns, stat groups, Agents and Maps as more groups in the SAME columns (audit Compare 5), leaders gated by sample size. */
export function CompareA({ data, base }: { data: CompareData; base: URLSearchParams }) {
  const { players } = data
  const mapTotals = new Map<string, { name: string; matches: number }>()
  for (const map of players.flatMap((player) => player.maps)) mapTotals.set(map.mapId, { name: map.name, matches: (mapTotals.get(map.mapId)?.matches ?? 0) + map.matches })
  const topMaps = [...mapTotals.entries()].sort((first, second) => second[1].matches - first[1].matches).slice(0, MAP_ROWS)
  const columnCount = players.length + 1
  const groupRow = (label: string, hint?: string) => (
    <tr key={label} className="border-t border-border bg-muted/40">
      <th scope="colgroup" colSpan={columnCount} className="px-3 py-2 text-left"><span className="font-display text-sm font-bold uppercase tracking-wider">{label}</span>{hint && <span className="ml-2 hidden text-xs font-normal text-muted-foreground sm:inline">{hint}</span>}</th>
    </tr>
  )
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><Legend className="max-w-3xl" /><AddPlayer data={data} base={base} /></div>
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table aria-label="Stat comparison" className="w-full table-fixed text-sm tabular-nums">
          <thead>
            <tr className="align-top">
              <th scope="col" className={cn(labelCell, "py-3")}>Stat</th>
              {players.map((player) => <th key={player.puuid} scope="col" className="min-w-[4.5rem] px-2 py-3 text-left font-normal sm:px-3"><PlayerHead player={player} base={base} players={players} size="sm" /></th>)}
            </tr>
          </thead>
          <tbody>
            {statGroups.flatMap((group) => [
              groupRow(group.label, group.hint),
              ...group.keys.map((key) => {
                const row = duelRowOf(key)
                const leaders = leadersOf(players, key)
                return (
                  <tr key={key} className="border-t border-border">
                    <th scope="row" className={labelCell}>{row.label}{row.lowerIsBetter && <span title="Lower is better" className="ml-1 text-muted-foreground">↓</span>}</th>
                    {players.map((player, index) => (
                      <td key={player.puuid} className={cn("px-2 py-2 sm:px-3", isThin(player) && "text-muted-foreground", leaders.includes(index) && "font-bold text-primary")}>
                        {row.format(player.values[key])}
                        {leaders.includes(index) && <span className="sr-only"> (leads)</span>}
                      </td>
                    ))}
                  </tr>
                )
              }),
            ])}
            {groupRow("Top agents")}
            <tr className="border-t border-border align-top">
              <th scope="row" className={labelCell}>Most played</th>
              {players.map((player) => (
                <td key={player.puuid} className="px-2 py-2 sm:px-3">
                  {player.topAgents.length === 0 ? "–" : (
                    <ul className="space-y-1.5">
                      {player.topAgents.map((agent) => (
                        <li key={agent.agentId} className="flex min-w-0 items-center gap-1.5 leading-tight">
                          <AgentIcon iconUrl={agent.iconUrl} name={agent.name} size="sm" className="shrink-0 max-sm:hidden" showTitle={false} />
                          <span className="min-w-0"><span className="block truncate">{agent.name}</span><span className="block text-xs text-muted-foreground">{agent.matches}×</span><span className="block text-xs text-muted-foreground">{formatPercent(agent.winPercent)}</span></span>
                        </li>
                      ))}
                    </ul>
                  )}
                </td>
              ))}
            </tr>
            {groupRow("Map win%", "Matches played in small text; under 5 is muted")}
            {topMaps.map(([mapId, map]) => (
              <tr key={mapId} className="border-t border-border">
                <th scope="row" className={labelCell}>{map.name}</th>
                {players.map((player) => <MapCell key={player.puuid} player={player} mapId={mapId} />)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <section aria-label="Together and Head-to-Head" className="space-y-2">
        <h2 className="font-display text-lg font-bold uppercase tracking-wider">Together</h2>
        <PairsTable pairs={data.pairs} />
      </section>
    </div>
  )
}

function MapCell({ player, mapId }: { player: PrototypePlayer; mapId: string }) {
  const map = player.maps.find((candidate) => candidate.mapId === mapId)
  if (!map) return <td className="px-2 py-2 text-muted-foreground sm:px-3">—</td>
  return (
    <td className={cn("px-2 py-2 sm:px-3", map.matches < MIN_PAIR_SAMPLE && "text-muted-foreground")}>
      {formatPercent(map.winPercent)} <span className="text-xs text-muted-foreground">{map.matches}×</span>
    </td>
  )
}
