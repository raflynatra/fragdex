import type { ProfileMatch } from "@/db/profile-matches"
import { startOfLocalDay } from "@/lib/directory"

export interface MatchDay<T extends ProfileMatch = ProfileMatch> {
  /** Local midnight (Admin PC time zone, `TZ` applies) of the day. */
  dayStart: number
  wins: number
  losses: number
  avgAcs: number | null
  /** Sum of tracked RR changes; null when no Match of the day has tracked RR. */
  netRr: number | null
  matches: T[]
}

/** Group newest-first Matches by local day (keeps order); draws count as neither W nor L. */
export function groupMatchesByDay<T extends ProfileMatch>(matches: T[]): MatchDay<T>[] {
  const byDay = Map.groupBy(matches, (match) => startOfLocalDay(match.startedAt))
  return [...byDay].map(([dayStart, dayMatches]) => {
    const acsValues = dayMatches.flatMap((match) => (match.acs === null ? [] : [match.acs]))
    const rrValues = dayMatches.flatMap((match) => (match.rrChange === null ? [] : [match.rrChange]))
    return {
      dayStart,
      wins: dayMatches.filter((match) => match.result === "W").length,
      losses: dayMatches.filter((match) => match.result === "L").length,
      avgAcs: acsValues.length ? acsValues.reduce((sum, acs) => sum + acs, 0) / acsValues.length : null,
      netRr: rrValues.length ? rrValues.reduce((sum, rr) => sum + rr, 0) : null,
      matches: dayMatches,
    }
  })
}

export interface MatchFilter {
  /** "W", "L" or "D"; anything else means all results. */
  result?: string
  mapId?: string
  agentId?: string
}

/** Matches passing the Matches tab filters (an empty filter keeps everything). */
export function filterMatches<T extends ProfileMatch>(matches: T[], filter: MatchFilter): T[] {
  return matches.filter((match) => (!filter.result || match.result === filter.result) && (!filter.mapId || match.mapId === filter.mapId) && (!filter.agentId || match.agentId === filter.agentId))
}
