import Link from "next/link"
import { cn } from "cn"
import { RankEmblem } from "@/components/atoms/rank-emblem"
import type { MatchDetailPlayer, MatchDetailTeam } from "@/db/match-detail"
import { formatAcs, formatKd } from "@/lib/format-stat"
import { EconomyView, ExcludedNote, fmt, fmtPercent, fmtSigned, metaLine, mapBackground, PlayerName, resultOf, RoundsView, SquadCards, TRACKED_BG } from "./parts"
import type { MatchProto } from "./data"
import { TABS, type VariantProps } from "./types"

const detailStats = (player: MatchDetailPlayer) => [
  ["+/-", fmtSigned(player.plusMinus)], ["K/D", formatKd(player.kd)], ["HS%", fmtPercent(player.hsPercent)], ["PS", fmt(player.performanceScore)],
  ["FB", player.firstBloods], ["FD", player.firstDeaths], ["MK", player.multiKills],
]

/** One player row: headline ACS (with a bar relative to the lobby best), K/D/A and ADR; the other 7 stats show inline from md up and in a tap-to-open panel below md. */
function PlayerRow({ proto, player, maxAcs }: { proto: MatchProto; player: MatchDetailPlayer; maxAcs: number }) {
  const tier = player.tierId ? proto.tiers.get(player.tierId) : undefined
  const stats = detailStats(player)
  return (
    <li className={cn("px-3 py-2", player.isTracked && TRACKED_BG)} data-tracked={player.isTracked}>
      <details className="group">
        <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 md:cursor-default md:grid-cols-[minmax(0,14rem)_4.5rem_6rem_3rem_1fr] [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-1.5">
            <PlayerName proto={proto} player={player} className="flex-1" />
            {tier && <RankEmblem iconUrl={tier.iconUrl} name={tier.name ?? "Rank"} size={20} />}
          </span>
          <span className="text-right md:text-left">
            <span className="block font-mono text-base font-semibold leading-none">{formatAcs(player.acs)}</span>
            <span className="mt-1 block h-1 w-12 rounded-full bg-muted md:w-14"><span className="block h-1 rounded-full bg-primary" style={{ width: `${Math.round(((player.acs ?? 0) / maxAcs) * 100)}%` }} /></span>
          </span>
          <span className="text-right font-mono text-sm md:text-left">{player.kills}/{player.deaths}/{player.assists}</span>
          <span className="hidden font-mono text-sm md:block"><span className="text-[10px] text-muted-foreground">ADR </span>{fmt(player.adr)}</span>
          <span className="hidden grid-cols-7 gap-2 text-right font-mono text-sm md:grid">
            {stats.map(([name, value]) => <span key={name}><span className="block text-[10px] text-muted-foreground">{name}</span>{value}</span>)}
          </span>
        </summary>
        <dl className="mt-2 grid grid-cols-4 gap-x-3 gap-y-2 border-t border-border pt-2 md:hidden">
          <div><dt className="text-[10px] uppercase text-muted-foreground">ADR</dt><dd className="font-mono text-sm">{fmt(player.adr)}</dd></div>
          {stats.map(([name, value]) => <div key={name}><dt className="text-[10px] uppercase text-muted-foreground">{name}</dt><dd className="font-mono text-sm">{value}</dd></div>)}
        </dl>
      </details>
    </li>
  )
}

function TeamList({ proto, team, label, colour, maxAcs }: { proto: MatchProto; team: MatchDetailTeam; label: string; colour: string; maxAcs: number }) {
  return (
    <section className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex items-baseline justify-between border-b border-border px-3 py-2">
        <h2 className={cn("font-display text-sm font-semibold uppercase tracking-wider", colour)}>{label} · {team.roundsWon}</h2>
        <span className="text-[10px] uppercase tracking-wider text-muted-foreground max-md:hidden">ACS · K/D/A · ADR · +/- · K/D · HS% · PS · FB · FD · MK</span>
        <span className="text-[10px] uppercase tracking-wider text-muted-foreground md:hidden">Tap a player for all stats</span>
      </div>
      <ul className="divide-y divide-border">{team.players.map((player) => <PlayerRow key={player.puuid} proto={proto} player={player} maxAcs={maxAcs} />)}</ul>
    </section>
  )
}

/** B, "Mobile-first versus": a symmetric versus header (your score | result and map | enemy score, each with its rank), a segmented tab control and a card-row scoreboard instead of a 12-column table. */
export function MatchB({ proto, tab, tabHref, roundHref }: VariantProps) {
  const { squadTeam, enemyTeam, word, colour } = resultOf(proto)
  const maxAcs = Math.max(1, ...[...squadTeam.players, ...enemyTeam.players].map((player) => player.acs ?? 0))
  const side = (team: MatchDetailTeam, label: string, labelColour: string, scoreColour: string) => {
    const tier = team.averageTierId === null ? null : proto.tiers.get(team.averageTierId)
    return (
      <div className="flex min-w-0 flex-col items-center">
        <span className={cn("text-[11px] font-medium uppercase tracking-wider", labelColour)}>{label}</span>
        <span className={cn("font-mono text-5xl font-bold leading-none sm:text-6xl", scoreColour)}>{team.roundsWon}</span>
        <span className="mt-1 inline-flex max-w-full items-center gap-1 text-xs text-muted-foreground">
          {tier && <RankEmblem iconUrl={tier.iconUrl} name={tier.name ?? "Rank"} size={20} />}<span className="truncate">{tier?.name ?? "Unranked"}</span>
        </span>
      </div>
    )
  }
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 space-y-4 px-4 py-4 sm:px-6 sm:py-6">
      <header className="rounded-lg border border-border bg-cover bg-center p-4 text-center sm:p-6" style={mapBackground(proto, "to bottom")}>
        <p className="text-xs font-medium uppercase tracking-wider text-primary">{metaLine(proto)}</p>
        <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          {side(squadTeam, "You", "text-win", "text-win")}
          <div>
            <h1 className={cn("font-display text-2xl font-bold uppercase leading-none sm:text-4xl", colour)}>{word}</h1>
            <p className="mt-1 font-display text-sm font-semibold uppercase tracking-wider sm:text-lg">{proto.mapName}</p>
          </div>
          {side(enemyTeam, "Enemy", "text-loss", "text-loss")}
        </div>
        <ExcludedNote proto={proto} />
      </header>
      <nav aria-label="Match sections" className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-card p-1">
        {TABS.map((tabItem) => (
          <Link key={tabItem.key} href={tabHref(tabItem.key)} scroll={false} aria-current={tabItem.key === tab ? "page" : undefined}
            className={cn("flex min-h-10 items-center justify-center rounded-md text-sm font-medium", tabItem.key === tab ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}>{tabItem.label}</Link>
        ))}
      </nav>
      {tab === "scoreboard" && (
        <>
          <SquadCards proto={proto} />
          <TeamList proto={proto} team={squadTeam} label="Your team" colour="text-win" maxAcs={maxAcs} />
          <TeamList proto={proto} team={enemyTeam} label="Enemy team" colour="text-loss" maxAcs={maxAcs} />
        </>
      )}
      {tab === "rounds" && <RoundsView proto={proto} hrefFor={roundHref} stripMode="scroll" />}
      {tab === "economy" && <EconomyView proto={proto} />}
    </main>
  )
}
