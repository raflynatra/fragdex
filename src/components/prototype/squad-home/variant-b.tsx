import Link from "next/link"
import { cn } from "cn"
import { ResultPips } from "@/components/atoms/result-pips"
import { formatWinPercent } from "@/lib/directory"
import { formatAcs, formatKd } from "@/lib/format-stat"
import { formatAgo } from "@/lib/sync-chip"
import { Activity, byRecency, MapArt, PageTitle, PlayerLink, Rank, resultStyle, Roster, YouBadge } from "./bits"
import { HighlightTiles } from "./highlights"
import type { HomeData, HomePlayer } from "./home-data"

function Stats({ player }: { player: HomePlayer }) {
  return (
    <dl className="grid grid-cols-3 gap-2 text-sm">
      {[["ACS", formatAcs(player.entry.acs)], ["K/D", formatKd(player.entry.kd)], ["Win%", formatWinPercent(player.entry.winPercent)]].map(([label, value]) => (
        <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-mono text-base">{value}</dd></div>
      ))}
    </dl>
  )
}

function Card({ player, data, isHero }: { player: HomePlayer; data: HomeData; isHero?: boolean }) {
  return (
    <li className={cn("relative grow overflow-hidden rounded-lg border border-border bg-card p-4", isHero ? "basis-full" : "basis-64", player.isYou && "border-primary/50")}>
      {isHero && player.agent?.portraitUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={player.agent.portraitUrl} alt="" className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-1/3 object-cover object-top opacity-30 [mask-image:linear-gradient(to_right,transparent,black_60%)] sm:block" />
      )}
      <div className="relative flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-2"><PlayerLink player={player} className={isHero ? "text-2xl" : "text-lg"} />{player.isYou && <YouBadge />}</p>
          <p className="truncate text-xs text-muted-foreground">{player.agent?.name ?? "no main agent"} · {player.entry.matchCount} Matches</p>
        </div>
        <Activity player={player} nowMs={data.nowMs} />
      </div>
      <div className={cn("relative mt-3 flex items-end justify-between gap-4", isHero && "sm:max-w-2xl")}>
        <Rank player={player} size={isHero ? 44 : 32} />
        <ResultPips results={player.entry.lastTen} />
      </div>
      <div className={cn("relative mt-3 border-t border-border pt-3", isHero && "sm:max-w-2xl")}><Stats player={player} /></div>
    </li>
  )
}

/** B: Uniform cards. "You" is a full-width hero; every card carries the same stats (ACS, K/D, Win%), sorted by recency; the grid is a wrapping flex so the last row grows to fill (no orphan). Highlights sit above the Match tiles with map art and a big score. */
export function SquadHomeB({ data }: { data: HomeData }) {
  const players = byRecency(data.players)
  const you = players.find((player) => player.isYou)
  const others = players.filter((player) => !player.isYou)
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
      <PageTitle squadName={data.squadName} count={players.length} playedToday={players.filter((player) => player.entry.today).length} mode={data.modeLabel} window={data.windowLabel} />
      <HighlightTiles data={data} />
      <ul className="mt-6 flex flex-wrap gap-3">
        {you && <Card player={you} data={data} isHero />}
        {others.map((player) => <Card key={player.entry.puuid} player={player} data={data} />)}
      </ul>
      <h2 className="mb-2 mt-8 font-display text-lg font-semibold uppercase tracking-wider">Recent Matches</h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {data.matches.map((match) => {
          const style = resultStyle[match.result]
          return (
            <li key={match.matchId} className="relative isolate overflow-hidden rounded-lg border border-border bg-card">
              <MapArt match={match} className="absolute inset-0 -z-10 size-full opacity-40" />
              <div className="flex h-full flex-col justify-between gap-6 bg-gradient-to-t from-card via-card/60 to-transparent p-3">
                <div className="flex items-baseline justify-between">
                  <span className={cn("text-xs font-semibold uppercase", style.text)}>{style.label}</span>
                  <span className="text-xs text-muted-foreground">{formatAgo(match.startedAt, data.nowMs)}</span>
                </div>
                <div className="flex items-end justify-between gap-2">
                  <div>
                    <Link href={match.href} className="font-mono text-3xl font-bold outline-none before:absolute before:inset-0 focus-visible:ring-2 focus-visible:ring-ring">{match.roundsWon}-{match.roundsLost}</Link>
                    <p className="text-xs text-muted-foreground">{match.map?.name ?? "Unknown map"}</p>
                  </div>
                  <Roster match={match} size="sm" />
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </main>
  )
}
