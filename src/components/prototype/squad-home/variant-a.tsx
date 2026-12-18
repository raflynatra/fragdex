import Link from "next/link"
import { cn } from "cn"
import { ResultPips } from "@/components/atoms/result-pips"
import { formatWinPercent } from "@/lib/directory"
import { formatAcs, formatKd } from "@/lib/format-stat"
import { formatAgo } from "@/lib/sync-chip"
import { Activity, AgentBadge, byRecency, MapArt, PageTitle, PlayerLink, Rank, resultStyle, Roster, YouBadge } from "./bits"
import { HighlightTiles } from "./highlights"
import type { HomeData } from "./home-data"

const columns = "grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_5.5rem_3.5rem_3.5rem_3.5rem_5.5rem]"

/** A: Roster board. Highlights strip on top, then one dense table of every Tracked Player (same stats for all, most recent first) beside a compact Recent Matches rail. No orphan grid row; table rows collapse to name + rank + activity below md. */
export function SquadHomeA({ data }: { data: HomeData }) {
  const players = byRecency(data.players)
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
      <PageTitle squadName={data.squadName} count={players.length} playedToday={players.filter((player) => player.entry.today).length} mode={data.modeLabel} window={data.windowLabel} />
      <HighlightTiles data={data} />
      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-labelledby="roster-heading">
          <h2 id="roster-heading" className="mb-2 font-display text-lg font-semibold uppercase tracking-wider">Players</h2>
          <div className="overflow-hidden rounded-lg border border-border bg-card">
            <div className={cn("hidden gap-3 border-b border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground md:grid", columns)}>
              <span>Player</span><span>Rank</span><span>Last 10</span><span className="text-right">ACS</span><span className="text-right">K/D</span><span className="text-right">Win%</span><span className="text-right">Active</span>
            </div>
            <ul className="divide-y divide-border">
              {players.map((player) => (
                <li key={player.entry.puuid} className={cn("grid items-center gap-3 px-4 py-2.5", columns, player.isYou && "bg-primary/5")}>
                  <span className="flex min-w-0 items-center gap-3">
                    <AgentBadge player={player} />
                    <span className="min-w-0">
                      <span className="flex items-center gap-2"><PlayerLink player={player} className="text-base" />{player.isYou && <YouBadge />}</span>
                      <span className="block truncate text-xs text-muted-foreground">{player.agent?.name ?? "no main agent"} · {player.entry.matchCount} Matches</span>
                    </span>
                  </span>
                  <span className="hidden md:block"><Rank player={player} /></span>
                  <span className="hidden md:block"><ResultPips results={player.entry.lastTen} /></span>
                  <span className="hidden text-right font-mono text-sm md:block">{formatAcs(player.entry.acs)}</span>
                  <span className="hidden text-right font-mono text-sm md:block">{formatKd(player.entry.kd)}</span>
                  <span className="hidden text-right font-mono text-sm md:block">{formatWinPercent(player.entry.winPercent)}</span>
                  <span className="flex flex-col items-end gap-1 md:items-end"><Activity player={player} nowMs={data.nowMs} /><span className="md:hidden"><Rank player={player} size={20} /></span></span>
                </li>
              ))}
            </ul>
          </div>
        </section>
        <section aria-labelledby="recent-heading">
          <h2 id="recent-heading" className="mb-2 font-display text-lg font-semibold uppercase tracking-wider">Recent Matches</h2>
          <ul className="space-y-2">
            {data.matches.map((match) => {
              const style = resultStyle[match.result]
              return (
                <li key={match.matchId} className="relative flex items-center gap-3 overflow-hidden rounded-lg border border-border bg-card p-2.5 pl-4">
                  <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1", style.stripe)} />
                  <MapArt match={match} className="h-11 w-16 shrink-0 rounded-md" />
                  <div className="min-w-0 flex-1">
                    <Link href={match.href} className="font-display font-semibold outline-none before:absolute before:inset-0 hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                      <span className={style.text}>{match.roundsWon}-{match.roundsLost}</span> <span className="font-normal text-muted-foreground">{match.map?.name ?? "Unknown map"}</span>
                    </Link>
                    <p className="text-xs text-muted-foreground">{formatAgo(match.startedAt, data.nowMs)}</p>
                  </div>
                  <Roster match={match} size="sm" />
                </li>
              )
            })}
          </ul>
        </section>
      </div>
    </main>
  )
}
