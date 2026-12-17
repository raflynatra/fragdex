import { Target } from "lucide-react"
import Link from "next/link"
import { EmptyBox } from "@/components/layout/state-box"
import { HolderIcon, type AgentIcons } from "@/components/squad/holder-icon"
import type { Award, AwardPlayer, Awards } from "@/db/awards"
import { carryParams, profileHref } from "@/lib/act-filter"
import { RANK_PLACEMENT_MATCHES } from "@/lib/directory"
import { AWARD_ROWS } from "@/components/squad/award-rows"

function PlayerLinks({ squadSlug, players, query, agentIcons }: { squadSlug: string; players: AwardPlayer[]; query: string; agentIcons: AgentIcons }) {
  return players.map((player) => (
    <span key={player.puuid} className="mr-3 inline-flex items-center gap-1.5">
      <HolderIcon player={player} agentIcons={agentIcons} />
      <Link href={carryParams(profileHref(squadSlug, player.riotId), new URLSearchParams(query))} className="hover:underline">{player.riotId}</Link>
    </span>
  ))
}

function AwardRow({ squadSlug, award, query, agentIcons }: { squadSlug: string; award: Award; query: string; agentIcons: AgentIcons }) {
  const row = AWARD_ROWS[award.key]
  return (
    <tr className="border-t border-border align-top">
      <th scope="row" className="py-2 pr-4 text-left font-normal">
        <span className="flex items-center gap-1.5 font-semibold text-amber-400"><row.icon aria-hidden className="size-4" />{row.name}</span>
        <span className="block text-xs text-muted-foreground">{row.stat}</span>
      </th>
      <td className="py-2 pr-4">{award.holders.length ? <PlayerLinks squadSlug={squadSlug} players={award.holders} query={query} agentIcons={agentIcons} /> : "—"}</td>
      <td className="py-2 pr-4 font-display font-bold">{award.value === null ? "—" : row.format(award.value)}</td>
      <td className="py-2 text-sm text-muted-foreground">
        {award.chasingValue === null ? "" : <span className="inline-flex flex-wrap items-center"><Target aria-label="Chasing" className="mr-1.5 size-4" /><PlayerLinks squadSlug={squadSlug} players={award.chasing} query={query} agentIcons={agentIcons} /> at {row.format(award.chasingValue)}</span>}
      </td>
    </tr>
  )
}

/** Nine Awards: holder(s), value, runner-up; players under 10 Matches are listed greyed and do not compete. */
export function AwardsTable({ squadSlug, awards, query, agentIcons }: { squadSlug: string; awards: Awards; query: string; agentIcons: AgentIcons }) {
  if (awards.awards.length === 0) {
    return <EmptyBox message="Not enough ranked players for Awards" hint={`Awards need at least 3 players with ${RANK_PLACEMENT_MATCHES} Matches in this Mode and Act. Switch Act → [All-time]`} />
  }
  return (
    <div className="space-y-3">
      <table className="w-full text-sm">
        <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
          <tr><th scope="col" className="py-2 pr-4 font-normal">Award</th><th scope="col" className="py-2 pr-4 font-normal">Holder</th><th scope="col" className="py-2 pr-4 font-normal">Value</th><th scope="col" className="py-2 font-normal">Chasing</th></tr>
        </thead>
        <tbody>{awards.awards.map((award) => <AwardRow key={award.key} squadSlug={squadSlug} award={award} query={query} agentIcons={agentIcons} />)}</tbody>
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
