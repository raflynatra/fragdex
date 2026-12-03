import type { MatchEconomy } from "@/db/match-economy"
import { BUY_TYPES } from "@/db/match-economy"

const CHART_HEIGHT = 160
const BAR_WIDTH = 8
const GROUP_WIDTH = 24

/** Grouped bars per Round: squad Team (win colour) and enemy (loss colour); faded when that Team lost the Round. */
function LoadoutChart({ rounds }: Pick<MatchEconomy, "rounds">) {
  const maxLoadout = Math.max(1, ...rounds.flatMap((round) => [round.squadLoadout ?? 0, round.enemyLoadout ?? 0]))
  /** Real bar, or a dashed outline stub for "no data" so it is not mistaken for an empty buy. */
  const bar = (loadout: number | null, x: number, label: string, className: string, isFaded: boolean) =>
    loadout === null ? (
      <rect x={x} y={CHART_HEIGHT - 6} width={BAR_WIDTH} height={6} fill="none" strokeDasharray="2 1" strokeWidth={1} className="stroke-muted-foreground">
        <title>{`${label}: no data`}</title>
      </rect>
    ) : (
      <rect x={x} y={CHART_HEIGHT - (loadout / maxLoadout) * CHART_HEIGHT} width={BAR_WIDTH} height={(loadout / maxLoadout) * CHART_HEIGHT} className={className} opacity={isFaded ? 0.35 : 1}>
        <title>{`${label}: ${Math.round(loadout)}`}</title>
      </rect>
    )
  return (
    <div className="overflow-x-auto">
      <table className="sr-only">
        <caption>Average loadout value per player in each Round</caption>
        <thead>
          <tr><th>Round</th><th>Squad</th><th>Enemy</th><th>Squad buy type</th><th>Winner</th></tr>
        </thead>
        <tbody>
          {rounds.map((round) => (
            <tr key={round.roundNo}>
              <td>{round.roundNo}</td>
              <td>{round.squadLoadout === null ? "No data" : Math.round(round.squadLoadout)}</td>
              <td>{round.enemyLoadout === null ? "No data" : Math.round(round.enemyLoadout)}</td>
              <td>{round.buyType ?? "No data"}</td>
              <td>{round.squadWon ? "Squad" : "Enemy"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <svg
        viewBox={`0 0 ${rounds.length * GROUP_WIDTH} ${CHART_HEIGHT + 14}`}
        style={{ minWidth: rounds.length * GROUP_WIDTH * 1.5 }}
        className="h-48 w-full"
        aria-hidden="true"
      >
        {rounds.map((round, index) => {
          const x = index * GROUP_WIDTH + 3
          return (
            <g key={round.roundNo}>
              {bar(round.squadLoadout, x, `Round ${round.roundNo} squad`, "fill-win", !round.squadWon)}
              {bar(round.enemyLoadout, x + BAR_WIDTH + 1, `Round ${round.roundNo} enemy`, "fill-loss", round.squadWon)}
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
            <p className="text-xs text-muted-foreground">Rounds won (tracked players)</p>
          </li>
        ))}
      </ul>
      <section className="rounded-lg border border-border bg-card p-4">
        <h2 className="font-display text-lg font-semibold uppercase tracking-wider">Loadout per Round</h2>
        <p className="mb-2 text-xs text-muted-foreground">Average per player. Green: your squad&apos;s Team, red: enemy; faded: lost the Round.</p>
        <LoadoutChart rounds={economy.rounds} />
      </section>
    </div>
  )
}
