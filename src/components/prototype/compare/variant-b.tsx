import { formatPercent } from "@/lib/format-stat"
import { cn } from "cn"
import { AgentIcon } from "@/components/atoms/agent-icon"
import type { CompareData, PrototypePlayer } from "./load"
import { AddPlayer, duelRowOf, isThin, leadersOf, Legend, PairsTable, PlayerHead, statGroups } from "./parts"

/** Bar length: share of the best value; for lower-is-better, the best (lowest) value gets the full bar. */
function barPercent(value: number | null, values: (number | null)[], lowerIsBetter?: boolean) {
  const present = values.filter((candidate): candidate is number => candidate !== null && candidate > 0)
  if (value === null || value <= 0 || !present.length) return 0
  return lowerIsBetter ? (Math.min(...present) / value) * 100 : (value / Math.max(...present)) * 100
}

/** B · Player cards on top, then one bar race per stat: works at any width because nothing is a column. Bars of thin players are hatched and dimmed. */
export function CompareB({ data, base }: { data: CompareData; base: URLSearchParams }) {
  const { players } = data
  return (
    <div className="space-y-6">
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {players.map((player) => (
          <li key={player.puuid} className="rounded-lg border border-border bg-card p-3">
            <PlayerHead player={player} base={base} players={players} />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {player.topAgents.slice(0, 3).map((agent) => <AgentIcon key={agent.agentId} iconUrl={agent.iconUrl} name={`${agent.name} · ${agent.matches} Matches · ${formatPercent(agent.winPercent)}`} size="sm" />)}
            </div>
          </li>
        ))}
        <li className="flex items-stretch"><AddPlayer data={data} base={base} className="w-full [&>summary]:h-full [&>summary]:min-h-16 [&>summary]:justify-center" /></li>
      </ul>
      <Legend />
      <div className="grid gap-4 lg:grid-cols-2">
        {statGroups.map((group) => (
          <section key={group.label} aria-label={group.label} className="rounded-lg border border-border bg-card p-4">
            <h2 className="font-display text-base font-bold uppercase tracking-wider">{group.label} <span className="ml-1 text-xs font-normal normal-case tracking-normal text-muted-foreground">{group.hint}</span></h2>
            <div className="mt-3 space-y-5">
              {group.keys.map((key) => {
                const row = duelRowOf(key)
                const leaders = leadersOf(players, key)
                const values = players.map((player) => player.values[key])
                return (
                  <div key={key}>
                    <h3 className="mb-1.5 text-sm font-medium">{row.label}{row.lowerIsBetter && <span className="ml-1.5 rounded bg-muted px-1.5 py-0.5 text-[11px] font-normal text-muted-foreground">↓ lower is better</span>}</h3>
                    <ul className="space-y-1.5">
                      {players.map((player, index) => <BarRow key={player.puuid} player={player} text={row.format(values[index])} percent={key === "matches" ? barPercent(values[index], values) : barPercent(values[index], values, row.lowerIsBetter)} isLeader={leaders.includes(index)} />)}
                    </ul>
                  </div>
                )
              })}
            </div>
          </section>
        ))}
      </div>
      <section aria-label="Together and Head-to-Head" className="space-y-2">
        <h2 className="font-display text-lg font-bold uppercase tracking-wider">Together</h2>
        <PairsTable pairs={data.pairs} />
      </section>
    </div>
  )
}

function BarRow({ player, text, percent, isLeader }: { player: PrototypePlayer; text: string; percent: number; isLeader: boolean }) {
  const thin = isThin(player)
  return (
    <li className="grid grid-cols-[4.5rem_1fr_3.5rem] items-center gap-2 text-sm sm:grid-cols-[6rem_1fr_4rem]">
      <span className={cn("truncate text-xs", thin ? "text-muted-foreground" : "text-foreground/80")}>{player.riotId.split("#")[0]}</span>
      <span className="h-2.5 overflow-hidden rounded-full bg-muted" role="presentation">
        <span className={cn("block h-full rounded-full", isLeader ? "bg-primary" : "bg-foreground/35", thin && "opacity-50")} style={{ width: `${percent}%` }} />
      </span>
      <span className={cn("text-right tabular-nums", thin && "text-muted-foreground", isLeader && "font-bold text-primary")}>{text}{isLeader && <span className="sr-only"> (leads)</span>}</span>
    </li>
  )
}
