import { cn } from "cn"
import { RankEmblem } from "@/components/atoms/rank-emblem"
import { formatAcs, formatKd } from "@/lib/format-stat"
import { ColumnGuide, EconomyView, ExcludedNote, fmt, fmtPercent, fmtSigned, lobbyOf, metaLine, mapBackground, PlayerName, resultOf, RoundsView, RrChip, ScoreTable, shortName, SquadCards, squadRr, TeamRank } from "./parts"
import type { VariantProps } from "./types"

const SECTIONS = [["scoreboard", "Scoreboard"], ["rounds", "Rounds"], ["economy", "Economy"]]

/** C, "One-page report": no tabs; header with a recap strip, then Scoreboard, Rounds and Economy in one scroll with jump links. The scoreboard is one lobby ranking (both Teams by ACS) with 6 columns that fit 390 px; the full 12-column tables sit behind a disclosure. */
export function MatchC({ proto, roundHref }: VariantProps) {
  const { squadTeam, enemyTeam, word, colour } = resultOf(proto)
  const lobby = lobbyOf(proto)
  const maxAcs = Math.max(1, ...lobby.map((player) => player.acs ?? 0))
  const topSquad = proto.match.squad[0]
  const squadTeamId = squadTeam.teamId
  const recap: [string, React.ReactNode][] = [
    ["Rounds", <span key="r" className="font-mono"><span className="text-win">{squadTeam.roundsWon}</span> : <span className="text-loss">{squadTeam.roundsLost}</span></span>],
    ["Squad RR", squadRr(proto) === null ? "—" : <RrChip key="rr" rr={squadRr(proto)} className="text-base" />],
    ["Best in squad", topSquad ? `${shortName(topSquad.riotId)} · ${formatAcs(topSquad.acs)} ACS` : "—"],
    ["Avg rank", <span key="rk" className="flex flex-wrap items-center gap-x-3"><TeamRank team={squadTeam} tiers={proto.tiers} size={20} /><span className="text-muted-foreground">vs</span><TeamRank team={enemyTeam} tiers={proto.tiers} size={20} /></span>],
  ]
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-4 sm:px-6 sm:py-6">
      <header className="overflow-hidden rounded-lg border border-border">
        <div className="bg-cover bg-center p-4 sm:p-6" style={mapBackground(proto)}>
          <p className="text-xs font-medium uppercase tracking-wider text-primary">{metaLine(proto)}</p>
          <h1 className="mt-1 font-display text-4xl font-bold uppercase leading-tight sm:text-5xl"><span className={colour}>{word}</span> <span className="text-foreground">on {proto.mapName}</span></h1>
          <ExcludedNote proto={proto} />
        </div>
        <dl className="grid grid-cols-2 gap-px bg-border md:grid-cols-4">
          {recap.map(([label, value]) => (
            <div key={label} className="bg-card px-3 py-2"><dt className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</dt><dd className="text-sm font-semibold">{value}</dd></div>
          ))}
        </dl>
        <nav aria-label="Jump to" className="flex gap-4 border-t border-border bg-card px-3 text-sm">
          {SECTIONS.map(([id, label]) => <a key={id} href={`#${id}`} className="flex min-h-11 items-center text-muted-foreground hover:text-foreground">{label}</a>)}
        </nav>
      </header>
      <section id="scoreboard" className="scroll-mt-32 space-y-3">
        <SquadCards proto={proto} />
        <h2 className="font-display text-lg font-semibold uppercase tracking-wider">Lobby ranking</h2>
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <table className="w-full table-fixed text-sm">
            <thead>
              <tr className="text-[10px] uppercase tracking-wider text-muted-foreground">
                <th scope="col" className="px-2 py-2 text-left font-normal">Player</th>
                <th scope="col" className="w-14 px-1 text-right font-normal">ACS</th>
                <th scope="col" className="w-20 px-1 text-right font-normal">K/D/A</th>
                <th scope="col" className="w-10 px-1 text-right font-normal">+/-</th>
                <th scope="col" className="hidden w-12 px-1 text-right font-normal sm:table-cell">ADR</th>
                <th scope="col" className="hidden w-12 px-1 text-right font-normal sm:table-cell">HS%</th>
                <th scope="col" className="hidden w-10 px-1 text-right font-normal sm:table-cell">FB</th>
              </tr>
            </thead>
            <tbody>
              {lobby.map((player) => (
                <tr key={player.puuid} data-tracked={player.isTracked} className={cn("border-t border-border", player.isTracked && "bg-primary/10")}>
                  <td className="px-2 py-1.5">
                    <span className="flex items-center gap-1.5">
                      <span aria-label={player.teamId === squadTeamId ? "Your team" : "Enemy team"} className={cn("h-8 w-1 shrink-0 rounded-full", player.teamId === squadTeamId ? "bg-win" : "bg-loss")} />
                      <PlayerName proto={proto} player={player} className="flex-1" />
                      {player.tierId && proto.tiers.get(player.tierId) && <span className="max-sm:hidden"><RankEmblem iconUrl={proto.tiers.get(player.tierId)!.iconUrl} name={proto.tiers.get(player.tierId)!.name ?? "Rank"} size={20} /></span>}
                    </span>
                  </td>
                  <td className="px-1 text-right font-mono"><span className="font-semibold">{formatAcs(player.acs)}</span><span className="mt-1 block h-1 rounded-full bg-muted"><span className="block h-1 rounded-full bg-primary" style={{ width: `${Math.round(((player.acs ?? 0) / maxAcs) * 100)}%` }} /></span></td>
                  <td className="px-1 text-right font-mono">{player.kills}/{player.deaths}/{player.assists}</td>
                  <td className="px-1 text-right font-mono">{fmtSigned(player.plusMinus)}</td>
                  <td className="hidden px-1 text-right font-mono sm:table-cell">{fmt(player.adr)}</td>
                  <td className="hidden px-1 text-right font-mono sm:table-cell">{fmtPercent(player.hsPercent)}</td>
                  <td className="hidden px-1 text-right font-mono sm:table-cell">{player.firstBloods}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <details className="rounded-lg border border-border bg-card p-3">
          <summary className="min-h-8 cursor-pointer text-sm font-medium">All 12 columns, by Team (K/D {formatKd(topSquad?.kd ?? null)} for {topSquad ? shortName(topSquad.riotId) : "squad"} and the rest)</summary>
          <div className="mt-3 space-y-3">
            <ScoreTable proto={proto} team={squadTeam} label="Your team" labelColour="text-win" />
            <ScoreTable proto={proto} team={enemyTeam} label="Enemy team" labelColour="text-loss" />
            <ColumnGuide />
          </div>
        </details>
      </section>
      <section id="rounds" className="scroll-mt-32 space-y-3"><h2 className="font-display text-2xl font-bold uppercase">Rounds</h2><RoundsView proto={proto} hrefFor={roundHref} stripMode="scroll" /></section>
      <section id="economy" className="scroll-mt-32 space-y-3"><h2 className="font-display text-2xl font-bold uppercase">Economy</h2><EconomyView proto={proto} /></section>
    </main>
  )
}
