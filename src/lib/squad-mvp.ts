import type { AwardKey, Awards, AwardPlayer } from "@/db/awards"

/** Points per Award placement; tied players share the placement and each gets its full points (Q1). */
export const MVP_POINTS = { first: 3, second: 2, third: 1 } as const

export interface MvpStanding extends AwardPlayer { points: number; awardsHeld: AwardKey[] }

/** Ranked players by Squad MVP points (3/2/1 per Award placement), highest first; "Awards held" = Awards where they hold 1st. */
export function computeSquadMvp(awards: Awards): MvpStanding[] {
  const standings = new Map<string, MvpStanding>()
  const add = (player: AwardPlayer, points: number, heldKey?: AwardKey) => {
    const standing = standings.get(player.puuid) ?? { puuid: player.puuid, riotId: player.riotId, agentId: player.agentId, points: 0, awardsHeld: [] }
    standing.points += points
    if (heldKey) standing.awardsHeld.push(heldKey)
    standings.set(player.puuid, standing)
  }
  for (const award of awards.awards) {
    for (const player of award.holders) add(player, MVP_POINTS.first, award.key)
    for (const player of award.chasing) add(player, MVP_POINTS.second)
    for (const player of award.third) add(player, MVP_POINTS.third)
  }
  return [...standings.values()].sort((first, second) => second.points - first.points || second.awardsHeld.length - first.awardsHeld.length || first.riotId.localeCompare(second.riotId))
}

/** Players sharing the top points (tied MVPs all show); the next two distinct point levels are #2 and #3. */
export function squadMvpPlaces(standings: MvpStanding[]): MvpStanding[][] {
  const distinctPoints = [...new Set(standings.map((standing) => standing.points))].slice(0, 3)
  return distinctPoints.map((points) => standings.filter((standing) => standing.points === points))
}

/** "1 pt" / "N pts". */
export const formatPoints = (points: number) => `${points} ${points === 1 ? "pt" : "pts"}`
