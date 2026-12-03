import Link from "next/link"
import { cn } from "cn"
import type { MatchDetail, MatchDetailPlayer, MatchDetailTeam } from "@/db/match-detail"
import { profileHref } from "@/lib/act-filter"
import { formatAcs, formatKd } from "@/lib/format-stat"

const formatOptional = (value: number | null) => (value === null ? "—" : value.toFixed(0))
// Matches played before tracking have no RR data, shown as an em dash.
const formatRrChange = (rrChange: number | null) => (rrChange === null ? "—" : `${rrChange > 0 ? "+" : ""}${rrChange} RR`)

function PlayerName({ player }: { player: MatchDetailPlayer }) {
  return (
    <span className="inline-flex items-center gap-2">
      {player.isTracked ? (
        <Link href={profileHref(player.riotId)} className="font-medium text-primary hover:underline">{player.riotId}</Link>
      ) : (
        <span>{player.riotId}</span>
      )}
      {player.isMatchMvp && <span className="rounded bg-primary px-1.5 text-xs font-semibold text-primary-foreground">MVP</span>}
      {player.isTeamMvp && <span className="rounded border border-primary px-1.5 text-xs text-primary">Team MVP</span>}
    </span>
  )
}

const columns = ["ACS", "PS", "K", "D", "A", "+/-", "K/D", "ADR", "HS%", "FB", "FD", "MK"]

function TeamTable({ team, label, tierName }: { team: MatchDetailTeam; label: string; tierName: string | null }) {
  return (
    <section className="overflow-x-auto rounded-lg border border-border bg-card">
      <h2 className="p-3 font-display text-lg font-semibold">
        {label} <span className="font-mono text-sm text-muted-foreground">{team.roundsWon}-{team.roundsLost}</span>
        {tierName && <span className="ml-2 text-sm font-normal text-muted-foreground">avg {tierName}</span>}
      </h2>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-muted-foreground">
            <th className="px-3 py-1 font-normal">Player</th>
            {columns.map((column) => <th key={column} className="px-2 py-1 text-right font-normal">{column}</th>)}
          </tr>
        </thead>
        <tbody>
          {team.players.map((player) => (
            <tr key={player.puuid} data-tracked={player.isTracked} className={cn("border-t border-border", player.isTracked && "bg-primary/10")}>
              <td className="px-3 py-1.5"><PlayerName player={player} /></td>
              {[
                formatAcs(player.acs), formatOptional(player.performanceScore), player.kills, player.deaths, player.assists,
                `${player.plusMinus > 0 ? "+" : ""}${player.plusMinus}`, formatKd(player.kd), formatOptional(player.adr),
                player.hsPercent === null ? "—" : `${Math.round(player.hsPercent)}%`, player.firstBloods, player.firstDeaths, player.multiKills,
              ].map((cell, cellIndex) => <td key={columns[cellIndex]} className="px-2 py-1.5 text-right font-mono">{cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

/** Squad cards plus both Team tables. */
export function MatchScoreboard({ match, tierNameOf }: { match: MatchDetail; tierNameOf: (team: MatchDetailTeam) => string | null }) {
  const [squadTeam, enemyTeam] = match.teams
  return (
    <>
      {match.squad.length > 0 && (
        <section aria-labelledby="squad-heading">
          <h2 id="squad-heading" className="mb-2 font-display text-lg font-semibold uppercase tracking-wider">Your squad in this match</h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {match.squad.map((player) => (
              <li key={player.puuid} className="rounded-lg border border-border bg-card p-3">
                <div className="flex items-center justify-between gap-2">
                  <Link href={profileHref(player.riotId)} className="font-medium hover:underline">{player.riotId}</Link>
                  <span className="font-mono text-sm" title={player.rrChange === null ? "RR not tracked before tracking began" : undefined}>{formatRrChange(player.rrChange)}</span>
                </div>
                <p className="mt-1 font-mono text-sm text-muted-foreground">
                  {player.kills}/{player.deaths}/{player.assists} · ACS {formatAcs(player.acs)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
      <TeamTable team={squadTeam} label="Your team" tierName={tierNameOf(squadTeam)} />
      <TeamTable team={enemyTeam} label="Enemy team" tierName={tierNameOf(enemyTeam)} />
    </>
  )
}
