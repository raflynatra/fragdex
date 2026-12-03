import { and, desc, eq, isNotNull } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { matchFilter } from "./match-filter"
import { matches, matchPlayers, matchTeams, mmrHistory } from "./schema"
import { resultOf, type MatchResult } from "@/lib/directory"

export interface ProfileMatch {
  matchId: string
  mapId: string | null
  agentId: string | null
  startedAt: number
  result: MatchResult
  roundsWon: number
  roundsLost: number
  /** Score per Round; null when no Round was played. */
  acs: number | null
  /** Tracked RR change; null for Matches played before tracking began (Q6). */
  rrChange: number | null
}

/** Counted Matches of `puuid` in the Mode and Act, newest first (Excluded Matches never appear). */
export function getProfileMatches(db: ReturnType<typeof openDatabase>["db"], puuid: string, queueId: string, seasonId: string | "all" | null, limit?: number): ProfileMatch[] {
  const query = db
    .select({
      matchId: matches.matchId, mapId: matches.mapId, agentId: matchPlayers.agentId, startedAt: matches.startedAt, roundsPlayed: matches.roundsPlayed,
      score: matchPlayers.score, won: matchTeams.won, roundsWon: matchTeams.roundsWon, roundsLost: matchTeams.roundsLost, rrChange: mmrHistory.rrChange,
    })
    .from(matchPlayers)
    .innerJoin(matches, eq(matches.matchId, matchPlayers.matchId))
    .innerJoin(matchTeams, and(eq(matchTeams.matchId, matchPlayers.matchId), eq(matchTeams.teamId, matchPlayers.teamId)))
    .leftJoin(mmrHistory, and(eq(mmrHistory.matchId, matchPlayers.matchId), eq(mmrHistory.puuid, matchPlayers.puuid), isNotNull(mmrHistory.rrChange)))
    .where(and(eq(matchPlayers.puuid, puuid), matchFilter(queueId, seasonId)))
    .orderBy(desc(matches.startedAt), desc(matches.matchId))
  return (limit ? query.limit(limit) : query).all().map((row) => ({
    matchId: row.matchId, mapId: row.mapId, agentId: row.agentId, startedAt: row.startedAt,
    result: resultOf(row.won, row.roundsWon, row.roundsLost), roundsWon: row.roundsWon, roundsLost: row.roundsLost,
    acs: row.roundsPlayed > 0 ? row.score / row.roundsPlayed : null, rrChange: row.rrChange,
  }))
}
