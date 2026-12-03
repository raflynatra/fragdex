import type { MatchEconomy } from "@/db/match-economy"
import { BUY_TYPES } from "@/db/match-economy"

const CHART_HEIGHT = 160
const BAR_WIDTH = 8
const GROUP_WIDTH = 24

/** Grouped bars per Round: squad Team (win colour) and enemy (loss colour); faded when that Team lost the Round. */
function LoadoutChart({ rounds }: Pick<MatchEconomy, "rounds">) {
  const maxLoadout = Math.max(1, ...rounds.flatMap((round) => [round.squadLoadout ?? 0, round.enemyLoadout ?? 0]))
  const barHeight = (loadout: number | null) => ((loadout ?? 0) / maxLoadout) * CHART_HEIGHT
  return (
    <div className="overflow-x-auto">
      <svg
        viewBox={`0 0 ${rounds.length * GROUP_WIDTH} ${CHART_HEIGHT + 14}`}
        style={{ minWidth: rounds.length * GROUP_WIDTH * 1.5 }}
        className="h-48 w-full"
        role="img"
        aria-label={`Average loadout value per player in each of ${rounds.length} Rounds, both Teams`}
      >
        {rounds.map((round, index) => {
          const x = index * GROUP_WIDTH + 3
          return (
            <g key={round.roundNo}>
              <rect x={x} y={CHART_HEIGHT - barHeight(round.squadLoadout)} width={BAR_WIDTH} height={barHeight(round.squadLoadout)} className="fill-win" opacity={round.squadWon ? 1 : 0.35}>
                <title>{`Round ${round.roundNo} squad: ${Math.round(round.squadLoadout ?? 0)}`}</title>
              </rect>
              <rect x={x + BAR_WIDTH + 1} y={CHART_HEIGHT - barHeight(round.enemyLoadout)} width={BAR_WIDTH} height={barHeight(round.enemyLoadout)} className="fill-loss" opacity={round.squadWon ? 0.35 : 1}>
                <title>{`Round ${round.roundNo} enemy: ${Math.round(round.enemyLoadout ?? 0)}`}</title>
              </rect>
              <text x={x + BAR_WIDTH} y={CHART_HEIGHT + 11} textAnchor="middle" fontSize={8} className="fill-muted-foreground">{round.roundNo}</text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

export function MatchEconomyTab({ economy }: { economy: MatchEconomy }) {
  if (!economy.rounds.length) return <p className="rounded-lg border border-border p-6 text-muted-foreground">No economy data for this Match.</p>
  return (
    <div className="space-y-4">
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {BUY_TYPES.map((buyType) => (
          <li key={buyType} className="rounded-lg border border-border bg-card p-4">
            <p className="text-sm text-muted-foreground">{buyType}</p>
            <p className="font-mono text-2xl font-bold">{economy.tiles[buyType].won}/{economy.tiles[buyType].played}</p>
            <p className="text-xs text-muted-foreground">Rounds won</p>
          </li>
        ))}
      </ul>
      <section className="rounded-lg border border-border bg-card p-4">
        <h2 className="font-display text-lg font-semibold">Loadout per Round</h2>
        <p className="mb-2 text-xs text-muted-foreground">Average per player. Green: your squad&apos;s Team, red: enemy; faded: lost the Round.</p>
        <LoadoutChart rounds={economy.rounds} />
      </section>
    </div>
  )
}
