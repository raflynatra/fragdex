import { Crosshair, Flame, Shield, Swords, Target, Timer, TrendingUp, Trophy, Users, type LucideIcon } from "lucide-react"
import Link from "next/link"
import { EmptyBox } from "@/components/layout/state-box"
import type { Award, AwardKey, AwardPlayer, Awards } from "@/db/awards"
import { carryParams, profileHref } from "@/lib/act-filter"
import { RANK_PLACEMENT_MATCHES } from "@/lib/directory"
import { formatPercent, formatStat } from "@/lib/format-stat"

const AWARD_ROWS: Record<AwardKey, { icon: LucideIcon; name: string; stat: string; format: (value: number) => string }> = {
  topFragger: { icon: Crosshair, name: "Top Fragger", stat: "ACS", format: (value) => formatStat(value) },
  sharpshooter: { icon: Target, name: "Sharpshooter", stat: "HS%", format: formatPercent },
  damageDealer: { icon: Flame, name: "Damage Dealer", stat: "ADR", format: (value) => formatStat(value) },
  opener: { icon: Swords, name: "Opener", stat: "First Bloods per Match", format: (value) => formatStat(value, 2) },
  clutchMaster: { icon: Shield, name: "Clutch Master", stat: "Clutches won", format: (value) => String(value) },
  teamPlayer: { icon: Users, name: "Team Player", stat: "KAST", format: formatPercent },
  winner: { icon: Trophy, name: "Winner", stat: "Win%", format: formatPercent },
  climber: { icon: TrendingUp, name: "Climber", stat: "RR gained, since tracking began", format: (value) => `+${value} RR` },
  grinder: { icon: Timer, name: "Grinder", stat: "Matches played", format: (value) => String(value) },
}

function PlayerLinks({ players, query }: { players: AwardPlayer[]; query: string }) {
  return players.map((player, index) => (
    <span key={player.puuid}>
      {index > 0 ? ", " : ""}
      <Link href={carryParams(profileHref(player.riotId), new URLSearchParams(query))} className="hover:underline">{player.riotId}</Link>
    </span>
  ))
}

function AwardRow({ award, query }: { award: Award; query: string }) {
  const row = AWARD_ROWS[award.key]
  return (
    <tr className="border-t border-border align-top">
      <th scope="row" className="py-2 pr-4 text-left font-normal">
        <span className="flex items-center gap-1.5 font-semibold text-amber-400"><row.icon aria-hidden className="size-4" />{row.name}</span>
        <span className="block text-xs text-muted-foreground">{row.stat}</span>
      </th>
      <td className="py-2 pr-4">{award.holders.length ? <PlayerLinks players={award.holders} query={query} /> : "—"}</td>
      <td className="py-2 pr-4 font-display font-bold">{award.value === null ? "—" : row.format(award.value)}</td>
      <td className="py-2 text-sm text-muted-foreground">
        {award.chasingValue === null ? "" : <>Chasing: <PlayerLinks players={award.chasing} query={query} /> at {row.format(award.chasingValue)}</>}
      </td>
    </tr>
  )
}

/** Nine Awards: holder(s), value, runner-up; players under 10 Matches are listed greyed and do not compete. */
export function AwardsTable({ awards, query }: { awards: Awards; query: string }) {
  if (awards.awards.length === 0) {
    return <EmptyBox message="Not enough ranked players for Awards" hint={`Awards need at least 3 players with ${RANK_PLACEMENT_MATCHES} Matches in this Mode and Act. Switch Act → [All-time]`} />
  }
  return (
    <div className="space-y-3">
      <table className="w-full text-sm">
        <thead className="sr-only">
          <tr><th scope="col">Award</th><th scope="col">Holder</th><th scope="col">Value</th><th scope="col">Chasing</th></tr>
        </thead>
        <tbody>{awards.awards.map((award) => <AwardRow key={award.key} award={award} query={query} />)}</tbody>
      </table>
      {awards.unranked.length > 0 && (
        <ul className="text-sm text-muted-foreground">
          {awards.unranked.map((player) => (
            <li key={player.puuid}>{player.riotId}: {player.matchCount}/{RANK_PLACEMENT_MATCHES} to rank</li>
          ))}
        </ul>
      )}
    </div>
  )
}
