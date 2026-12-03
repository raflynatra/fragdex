import Link from "next/link"
import { AgentIcon } from "@/components/atoms/agent-icon"
import { RankEmblem } from "@/components/atoms/rank-emblem"
import { bestIndexes, duelRows, type DuelValues } from "@/lib/compare"
import { cn } from "cn"

export interface DuelPlayer {
  riotId: string
  profileHref: string
  agent: { name: string; iconUrl: string | null } | null
  rank: { name: string; iconUrl: string | null } | null
  values: DuelValues
}

/** One column per player; the best value per row is bold in the accent colour (ties highlight all). */
export function StatDuel({ players, rankLabelPrefix }: { players: DuelPlayer[]; rankLabelPrefix: string | null }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table aria-label="Stat comparison" className="w-full text-sm">
        <thead>
          <tr className="border-b border-border align-bottom">
            <th scope="col" className="p-3 text-left text-xs font-normal uppercase tracking-wide text-muted-foreground">Stat</th>
            {players.map((player) => (
              <th key={player.riotId} scope="col" className="min-w-36 p-3 text-left font-normal">
                <Link href={player.profileHref} className="flex items-center gap-2 font-display text-base font-semibold hover:underline">
                  {player.agent && <AgentIcon iconUrl={player.agent.iconUrl} name={player.agent.name} />}
                  {player.riotId}
                </Link>
                <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                  {player.rank ? (<><RankEmblem iconUrl={player.rank.iconUrl} name={player.rank.name} size={20} />{rankLabelPrefix ? `${rankLabelPrefix} · ` : ""}{player.rank.name}</>) : "not ranked yet"}
                </p>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {duelRows.map((row) => {
            const best = bestIndexes(players.map((player) => player.values[row.key]), row.lowerIsBetter)
            return (
              <tr key={row.key} className="border-b border-border last:border-0">
                <th scope="row" className="p-3 text-left text-xs font-normal uppercase tracking-wide text-muted-foreground">{row.label}</th>
                {players.map((player, index) => (
                  <td key={player.riotId} className={cn("p-3 tabular-nums", best.includes(index) && "font-bold text-primary")}>
                    {row.format(player.values[row.key])}
                    {best.includes(index) && <span className="sr-only"> (best)</span>}
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
