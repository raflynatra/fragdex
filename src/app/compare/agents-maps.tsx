import { AgentIcon } from "@/components/atoms/agent-icon"
import type { CompareAgentsMaps } from "@/db/compare-agents-maps"
import { formatPercent } from "@/lib/format-stat"

export interface AgentsMapsPlayer extends CompareAgentsMaps { riotId: string }

/** Win% with the sample size, so a 100% over one Match reads as thin. */
const formatMapWin = (map: AgentsMapsPlayer["maps"][number] | undefined) =>
  map ? `${formatPercent(map.winPercent)} · ${map.matches} ${map.matches === 1 ? "Match" : "Matches"}` : formatPercent(null)

/** Per-player columns: top 3 agents (Matches, Win%), then win% per map (one row per map any player played). */
export function AgentsMaps({ players }: { players: AgentsMapsPlayer[] }) {
  const mapNames = new Map(players.flatMap((player) => player.maps.map((map) => [map.mapId, map.name] as const)))
  const mapMatchTotals = new Map<string, number>()
  for (const map of players.flatMap((player) => player.maps)) mapMatchTotals.set(map.mapId, (mapMatchTotals.get(map.mapId) ?? 0) + map.matches)
  const mapIds = [...mapNames.keys()].sort((first, second) => mapMatchTotals.get(second)! - mapMatchTotals.get(first)! || first.localeCompare(second))
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table aria-label="Agents and Maps" className="w-full text-sm">
        <thead>
          <tr className="border-b border-border">
            <th scope="col" className="p-3 text-left text-xs font-normal uppercase tracking-wide text-muted-foreground">Agents &amp; Maps</th>
            {players.map((player) => <th key={player.puuid} scope="col" className="min-w-36 p-3 text-left font-display text-base font-semibold">{player.riotId}</th>)}
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-border align-top">
            <th scope="row" className="p-3 text-left text-xs font-normal uppercase tracking-wide text-muted-foreground">Top agents</th>
            {players.map((player) => (
              <td key={player.puuid} className="p-3">
                {player.topAgents.length === 0 ? "–" : (
                  <ul className="space-y-1">
                    {player.topAgents.map((agent) => (
                      <li key={agent.agentId} className="flex items-center gap-2 tabular-nums">
                        <AgentIcon iconUrl={agent.iconUrl} name={agent.name} />
                        <span>{agent.name} · {agent.matches} {agent.matches === 1 ? "Match" : "Matches"} · {formatPercent(agent.winPercent)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </td>
            ))}
          </tr>
          {mapIds.map((mapId) => (
            <tr key={mapId} className="border-b border-border last:border-0">
              <th scope="row" className="p-3 text-left text-xs font-normal uppercase tracking-wide text-muted-foreground">{mapNames.get(mapId)} Win%</th>
              {players.map((player) => <td key={player.puuid} className="p-3 tabular-nums">{formatMapWin(player.maps.find((map) => map.mapId === mapId))}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
