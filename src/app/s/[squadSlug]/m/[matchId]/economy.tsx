import type { MatchEconomy } from "@/db/match-economy"
import { BUY_TYPES } from "@/db/match-economy"
import { ScrollCue } from "@/components/atoms/scroll-cue"
import { SectionHeading } from "@/components/atoms/section-heading"

const CHART_HEIGHT = 160
const TOP_PADDING = 8
const AXIS_WIDTH = 34
const BAR_WIDTH = 8
const GROUP_WIDTH = 24
const REGULATION_HALF = 12
const GRIDLINE_COUNT = 4

/** Grouped bars per Round: squad Team (teal) and enemy (slate); faded when that Team lost the Round. */
function LoadoutChart({ rounds }: Pick<MatchEconomy, "rounds">) {
  const maxLoadout = Math.max(1, ...rounds.flatMap((round) => [round.squadLoadout ?? 0, round.enemyLoadout ?? 0]))
  const gridStep = Math.max(1000, Math.ceil(maxLoadout / GRIDLINE_COUNT / 1000) * 1000)
  const scaleMax = gridStep * GRIDLINE_COUNT
  const yOf = (loadout: number) => TOP_PADDING + CHART_HEIGHT - (loadout / scaleMax) * CHART_HEIGHT
  const baseline = TOP_PADDING + CHART_HEIGHT
  const chartWidth = AXIS_WIDTH + rounds.length * GROUP_WIDTH
  // Halftime: where the stored round sides flip; else the regulation half when the Match went past it.
  const swapIndex = rounds.findIndex((round) => round.swapBefore)
  const halftimeIndex = swapIndex > 0 ? swapIndex : rounds.length > REGULATION_HALF ? REGULATION_HALF : -1
  /** Real bar, or a dashed outline stub for "no data" so it is not mistaken for an empty buy. */
  const bar = (loadout: number | null, x: number, label: string, className: string, isFaded: boolean) =>
    loadout === null ? (
      <rect x={x} y={baseline - 6} width={BAR_WIDTH} height={6} fill="none" strokeDasharray="2 1" strokeWidth={1} className="stroke-muted-foreground">
        <title>{`${label}: no data`}</title>
      </rect>
    ) : (
      <rect x={x} y={yOf(loadout)} width={BAR_WIDTH} height={baseline - yOf(loadout)} rx={1} className={className} opacity={isFaded ? 0.35 : 1}>
        <title>{`${label}: ${Math.round(loadout)}`}</title>
      </rect>
    )
  return (
    <div className="relative overflow-hidden">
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
      <ScrollCue tabIndex={0} role="group" aria-label="Economy chart, scrolls sideways" className="outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <svg
          viewBox={`0 0 ${chartWidth} ${baseline + 30}`}
          style={{ minWidth: chartWidth * 1.5 }}
          className="h-auto w-full"
          role="img"
          aria-label="Bar chart of average loadout value per Round for your squad and the enemy, with the Round winner marked under each Round number. The same data is in the table above."
        >
          {Array.from({ length: GRIDLINE_COUNT }, (_, index) => {
            const gridValue = gridStep * (index + 1)
            return (
              <g key={gridValue}>
                <line x1={AXIS_WIDTH} x2={chartWidth} y1={yOf(gridValue)} y2={yOf(gridValue)} strokeDasharray="2 3" strokeWidth={0.5} className="stroke-border" />
                <text x={AXIS_WIDTH - 6} y={yOf(gridValue) + 3} textAnchor="end" fontSize={8} className="fill-muted-foreground">{`${gridValue / 1000}k`}</text>
              </g>
            )
          })}
          {halftimeIndex > 0 && (
            <line x1={AXIS_WIDTH + halftimeIndex * GROUP_WIDTH} x2={AXIS_WIDTH + halftimeIndex * GROUP_WIDTH} y1={0} y2={baseline + 24} strokeDasharray="2 2" strokeWidth={0.75} className="stroke-muted-foreground" />
          )}
          {rounds.map((round, index) => {
            const x = AXIS_WIDTH + index * GROUP_WIDTH + 3
            return (
              <g key={round.roundNo}>
                {bar(round.squadLoadout, x, `Round ${round.roundNo} squad`, "fill-primary", !round.squadWon)}
                {bar(round.enemyLoadout, x + BAR_WIDTH + 1, `Round ${round.roundNo} enemy`, "fill-slate-400", round.squadWon)}
                <text x={x + BAR_WIDTH} y={baseline + 13} textAnchor="middle" fontSize={8} className="fill-muted-foreground">{round.roundNo}</text>
                <circle cx={x + BAR_WIDTH} cy={baseline + 23} r={2} fill="currentColor" className={round.squadWon ? "text-win" : "text-loss"}>
                  <title>{`Round ${round.roundNo} won by ${round.squadWon ? "your squad" : "the enemy"}`}</title>
                </circle>
              </g>
            )
          })}
        </svg>
      </ScrollCue>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <li className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2 rounded-full bg-primary" />Your team loadout</li>
        <li className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2 rounded-full bg-slate-400" />Enemy loadout</li>
        <li>Faded bar = lost that round · dot = round winner{halftimeIndex > 0 && " · dashed line = halftime"}</li>
      </ul>
    </div>
  )
}

export function MatchEconomyTab({ economy }: { economy: MatchEconomy }) {
  if (!economy.rounds.length) return <p className="rounded-lg border border-border p-6 text-muted-foreground">No economy data for this Match.</p>
  return (
    <div className="space-y-4">
      <ul className="grid grid-cols-2 divide-x divide-y divide-border overflow-hidden rounded-lg border border-border bg-card md:grid-cols-4 md:divide-y-0">
        {BUY_TYPES.map((buyType) => {
          const { won, played } = economy.tiles[buyType]
          return (
            <li key={buyType} className="p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{buyType} rounds</p>
              <p className="font-mono text-2xl font-bold">{won}/{played}</p>
              <p className="text-xs text-muted-foreground">{played ? `${Math.round((won / played) * 100)}% won` : "No Rounds"}</p>
            </li>
          )
        })}
      </ul>
      <section className="rounded-lg border border-border bg-card p-4">
        <SectionHeading as="h2">Loadout per Round</SectionHeading>
        <p className="mb-2 text-xs text-muted-foreground">Average per player. Tiles count the Tracked Players&apos; own buys.</p>
        <LoadoutChart rounds={economy.rounds} />
      </section>
    </div>
  )
}
