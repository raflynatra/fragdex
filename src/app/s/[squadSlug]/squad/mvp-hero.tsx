import { Crown } from "lucide-react"
import Link from "next/link"
import { EmptyBox } from "@/components/layout/state-box"
import { AWARD_ROWS } from "@/components/squad/award-rows"
import { HolderIcon, type AgentIcons } from "@/components/squad/holder-icon"
import type { Awards } from "@/db/awards"
import { carryParams, profileHref } from "@/lib/act-filter"
import { computeSquadMvp, squadMvpPlaces, type MvpStanding } from "@/lib/squad-mvp"

const chipClassName = "rounded-full border border-amber-400/40 bg-amber-400/10 px-2.5 py-0.5 text-xs text-amber-300"

function Names({ squadSlug, standings, query, agentIcons, withIcon = false }: { squadSlug: string; standings: MvpStanding[]; query: string; agentIcons: AgentIcons; withIcon?: boolean }) {
  return standings.map((standing, index) => (
    <span key={standing.puuid} className={withIcon ? "inline-flex items-center gap-1.5" : undefined}>
      {index > 0 ? ", " : ""}
      {withIcon && <HolderIcon player={standing} agentIcons={agentIcons} />}
      <Link href={carryParams(profileHref(squadSlug, standing.riotId), new URLSearchParams(query))} className="hover:underline">{standing.riotId}</Link>
    </span>
  ))
}

/** Squad MVP hero: leader(s) with points and Awards held as chips, #2 and #3, points rule as small print. */
export function MvpHero({ squadSlug, awards, actLabel, query, agentIcons }: { squadSlug: string; awards: Awards; actLabel: string; query: string; agentIcons: AgentIcons }) {
  const [leaders, second, third] = squadMvpPlaces(computeSquadMvp(awards))
  if (!leaders) return <EmptyBox message="No Squad MVP yet" hint="It appears once 3 players have 10 Matches in this Mode and Act." />
  const runnersUp = [{ place: "#2", standings: second }, { place: "#3", standings: third }].filter((runnerUp) => runnerUp.standings)
  return (
    <div className="space-y-4 rounded-lg border border-amber-400/30 bg-muted/30 p-6">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-amber-400"><Crown aria-hidden className="size-4" />Squad MVP · {actLabel}</p>
      <ul className="space-y-3">
        {leaders.map((leader) => (
          <li key={leader.puuid} className="space-y-2">
            <p className="flex items-center gap-3 font-display text-2xl font-bold"><HolderIcon player={leader} agentIcons={agentIcons} size="lg" /><Names squadSlug={squadSlug} standings={[leader]} query={query} agentIcons={agentIcons} /><span className="text-amber-400">{leader.points} pts</span></p>
            <ul className="flex flex-wrap gap-1.5" aria-label="Awards held">
              {leader.awardsHeld.map((awardKey) => <li key={awardKey} className={chipClassName}>{AWARD_ROWS[awardKey].name}</li>)}
            </ul>
          </li>
        ))}
      </ul>
      {runnersUp.length > 0 && (
        <ul className="flex flex-wrap gap-2 text-sm">
          {runnersUp.map(({ place, standings }) => (
            <li key={place} className={`${chipClassName} inline-flex items-center gap-1.5`}>{place} <Names squadSlug={squadSlug} standings={standings} query={query} agentIcons={agentIcons} withIcon /> · {standings[0].points} pts</li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">Points per Award: 1st 3, 2nd 2, 3rd 1. Players sharing a placement each get its points. Only ranked players (10+ Matches) compete.</p>
    </div>
  )
}
