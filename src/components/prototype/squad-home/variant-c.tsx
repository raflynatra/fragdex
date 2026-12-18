import Link from "next/link"
import { cn } from "cn"
import { ResultPips } from "@/components/atoms/result-pips"
import { startOfLocalDay } from "@/lib/directory"
import { formatAgo } from "@/lib/sync-chip"
import { Activity, AgentBadge, byRecency, MapArt, PageTitle, PlayerLink, Rank, resultStyle, Roster, YouBadge } from "./bits"
import { HighlightTiles } from "./highlights"
import type { HomeData, HomeMatch } from "./home-data"

function dayLabel(startedAt: number, nowMs: number) {
  const dayDiff = Math.round((startOfLocalDay(nowMs) - startOfLocalDay(startedAt)) / 86_400_000)
  return dayDiff === 0 ? "Today" : dayDiff === 1 ? "Yesterday" : new Date(startedAt).toLocaleDateString("en", { weekday: "long", day: "numeric", month: "short" })
}

/** C: Activity first. A Matches feed grouped by day (big map art, score, who played) is the main column; a rail holds Highlights and a compact player list. On mobile Highlights scroll sideways on top and the feed follows the list. */
export function SquadHomeC({ data }: { data: HomeData }) {
  const players = byRecency(data.players)
  const days = new Map<string, HomeMatch[]>()
  for (const match of data.matches) {
    const label = dayLabel(match.startedAt, data.nowMs)
    days.set(label, [...(days.get(label) ?? []), match])
  }
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
      <PageTitle squadName={data.squadName} count={players.length} playedToday={players.filter((player) => player.entry.today).length} mode={data.modeLabel} window={data.windowLabel} />
      <HighlightTiles data={data} className="lg:hidden" />
      <div className="mt-6 grid items-start gap-6 lg:mt-0 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <section aria-labelledby="feed-heading" className="max-lg:order-2">
          <h2 id="feed-heading" className="mb-2 font-display text-lg font-semibold uppercase tracking-wider">Recent Matches</h2>
          {[...days].map(([label, dayMatches]) => (
            <div key={label} className="mb-4">
              <h3 className="mb-2 text-sm font-semibold text-muted-foreground">{label}</h3>
              <ul className="space-y-2">
                {dayMatches.map((match) => {
                  const style = resultStyle[match.result]
                  return (
                    <li key={match.matchId} className="relative isolate flex items-center gap-4 overflow-hidden rounded-lg border border-border bg-card p-3">
                      <MapArt match={match} className="absolute inset-y-0 left-0 -z-10 w-2/3 opacity-30 [mask-image:linear-gradient(to_right,black,transparent)]" />
                      <span className={cn("min-w-20 shrink-0 whitespace-nowrap font-mono text-3xl font-bold sm:min-w-24", style.text)}>{match.roundsWon}-{match.roundsLost}</span>
                      <div className="min-w-0 flex-1">
                        <Link href={match.href} className="font-display text-lg font-semibold outline-none before:absolute before:inset-0 hover:underline focus-visible:ring-2 focus-visible:ring-ring">{style.label} · {match.map?.name ?? "Unknown map"}</Link>
                        <p className="truncate text-xs text-muted-foreground">{match.agents.map((agent) => agent.riotId.split("#")[0]).join(", ")} · {formatAgo(match.startedAt, data.nowMs)}</p>
                      </div>
                      <Roster match={match} />
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </section>
        <aside className="space-y-6 max-lg:order-1">
          <HighlightTiles data={data} className="hidden flex-col overflow-visible lg:flex" />
          <section aria-labelledby="players-heading">
            <h2 id="players-heading" className="mb-2 font-display text-lg font-semibold uppercase tracking-wider">Players</h2>
            <ul className="divide-y divide-border rounded-lg border border-border bg-card">
              {players.map((player) => (
                <li key={player.entry.puuid} className="flex items-center gap-3 px-3 py-2">
                  <AgentBadge player={player} className="size-8" />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2"><PlayerLink player={player} />{player.isYou && <YouBadge />}</p>
                    <Rank player={player} size={18} />
                  </div>
                  <div className="flex flex-col items-end gap-1"><Activity player={player} nowMs={data.nowMs} /><ResultPips results={player.entry.lastTen} /></div>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </main>
  )
}
