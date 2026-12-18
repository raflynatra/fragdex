import Link from "next/link"
import { cn } from "cn"
import type { CompareData } from "./load"
import { AddPlayer, duelRowOf, isThin, leadersOf, MIN_SAMPLE, PairsTable, PlayerHead, statGroups } from "./parts"

/** Signed difference vs the baseline; `good` accounts for lower-is-better. */
function deltaOf(value: number | null, baseline: number | null, lowerIsBetter?: boolean) {
  if (value === null || baseline === null || value === baseline) return null
  const difference = value - baseline
  if (Math.abs(difference) < 0.005) return null
  const isRatio = Math.abs(baseline) < 10
  return { text: `${difference > 0 ? "+" : "−"}${Math.abs(difference).toFixed(isRatio ? 2 : Math.abs(difference) < 10 ? 1 : 0)}`, good: lowerIsBetter ? difference < 0 : difference > 0 }
}

/** C · Pick a baseline (`?base=`), then every other player is a delta against it; a verdict strip counts leads per player first. */
export function CompareC({ data, base, baselineRiotId }: { data: CompareData; base: URLSearchParams; baselineRiotId: string | null }) {
  const { players } = data
  const baseline = players.find((player) => player.riotId === baselineRiotId) ?? players[0]
  const others = players.filter((player) => player !== baseline)
  const orderedPlayers = [baseline, ...others]
  const leadCounts = players.map((player) => statGroups.flatMap((group) => group.keys).filter((key) => leadersOf(players, key).includes(players.indexOf(player))).length)
  const totalStats = statGroups.flatMap((group) => group.keys).filter((key) => key !== "matches").length
  const baselineHref = (riotId: string) => { const next = new URLSearchParams(base); next.set("base", riotId); return `/prototype/compare?${next}` }
  return (
    <div className="space-y-6">
      <section aria-label="Who leads" className="rounded-lg border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold uppercase tracking-wider">Who leads</h2>
          <AddPlayer data={data} base={base} />
        </div>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {players.map((player, index) => (
            <li key={player.puuid} className={cn("rounded-md border p-3", player === baseline ? "border-primary/60 bg-primary/5" : "border-border")}>
              <PlayerHead player={player} base={base} players={players} />
              <p className="mt-2 text-2xl font-bold tabular-nums">{leadCounts[index]}<span className="text-sm font-normal text-muted-foreground"> / {totalStats} stats led</span></p>
              {isThin(player) && <p className="text-xs text-muted-foreground">Under {MIN_SAMPLE} Matches: leads not counted.</p>}
              {player === baseline ? <p className="mt-1 text-xs font-medium text-primary">Baseline</p> : <Link href={baselineHref(player.riotId)} className="mt-1 inline-block text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">Use as baseline</Link>}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">Others show the gap to the baseline. <span className="font-medium text-win">Green</span> = better, <span className="font-medium text-loss">red</span> = worse (First Deaths: lower is better). Thin players are muted.</p>
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        {statGroups.map((group) => (
          <section key={group.label} aria-label={group.label} className="rounded-lg border border-border bg-card">
            <h2 className="border-b border-border px-4 py-2.5 font-display text-base font-bold uppercase tracking-wider">{group.label}</h2>
            <div className="divide-y divide-border">
              {group.keys.map((key) => {
                const row = duelRowOf(key)
                const leaders = leadersOf(players, key)
                const baselineValue = baseline.values[key]
                return (
                  <div key={key} className="px-4 py-3">
                    <h3 className="mb-1.5 text-sm font-medium">{row.label}{row.lowerIsBetter && <span className="ml-1.5 text-xs font-normal text-muted-foreground">↓ lower is better</span>}</h3>
                    <ul className="space-y-1">
                      {orderedPlayers.map((player) => {
                        const value = player.values[key]
                        const delta = player === baseline || key === "matches" ? null : deltaOf(value, baselineValue, row.lowerIsBetter)
                        const isLeader = leaders.includes(players.indexOf(player))
                        return (
                          <li key={player.puuid} className="flex items-baseline gap-2 text-sm tabular-nums">
                            <span className={cn("min-w-0 flex-1 truncate", isThin(player) ? "text-muted-foreground" : "text-foreground/80")}>{player.riotId.split("#")[0]}{player === baseline && <span className="ml-1 text-xs text-muted-foreground">(base)</span>}</span>
                            <span className={cn("w-16 text-right", isThin(player) && "text-muted-foreground", isLeader && "font-bold text-primary")}>{row.format(value)}{isLeader && <span className="sr-only"> (leads)</span>}</span>
                            <span className={cn("w-14 text-right text-xs", delta ? (isThin(player) ? "text-muted-foreground" : delta.good ? "text-win" : "text-loss") : "text-transparent")}>{delta ? delta.text : "·"}</span>
                          </li>
                        )
                      })}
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

