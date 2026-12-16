import { and, desc, eq, inArray } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { matchFilter } from "./match-filter"
import { matches, matchPlayers, matchTeams, players } from "./schema"
import { resultOf, type MatchResult } from "@/lib/directory"

export interface RecentMatch {
  matchId: string
  mapId: string | null
  startedAt: number
  result: MatchResult
  /** Rounds of the Squad's Team, then of the opponents. */
  roundsWon: number
  roundsLost: number
  /** Active Tracked Players who played it (Admin first, then Riot ID), with their agent. */
  squad: { puuid: string; riotId: string; agentId: string | null }[]
}

export const RECENT_MATCHES_LIMIT = 8

/** Newest counted Matches in the Mode and Act with at least one active Tracked Player; Excluded Matches are left out. */
export function getRecentMatches(
  db: ReturnType<typeof openDatabase>["db"],
  trackedPuuids: string[],
  queueId: string = "competitive",
  seasonId: string | "all" | null = "all",
  limit: number = RECENT_MATCHES_LIMIT,
): RecentMatch[] {
  const newestMatchIds = db
    .selectDistinct({ matchId: matches.matchId, startedAt: matches.startedAt })
    .from(matchPlayers)
    .innerJoin(matches, eq(matches.matchId, matchPlayers.matchId))
    .innerJoin(players, eq(players.puuid, matchPlayers.puuid))
    .where(and(inArray(players.puuid, trackedPuuids), matchFilter(queueId, seasonId)))
    .orderBy(desc(matches.startedAt), desc(matches.matchId))
    .limit(limit)
    .all()
    .map((row) => row.matchId)
  if (newestMatchIds.length === 0) return []
  const squadRows = db
    .select({ matchId: matches.matchId, mapId: matches.mapId, startedAt: matches.startedAt, puuid: players.puuid, riotId: players.riotId, isAdmin: players.isAdmin, teamId: matchPlayers.teamId, agentId: matchPlayers.agentId })
    .from(matchPlayers)
    .innerJoin(matches, eq(matches.matchId, matchPlayers.matchId))
    .innerJoin(players, eq(players.puuid, matchPlayers.puuid))
    .where(and(inArray(players.puuid, trackedPuuids), inArray(matches.matchId, newestMatchIds)))
    .orderBy(desc(players.isAdmin), players.riotId)
    .all()
  const rowsByMatch = Map.groupBy(squadRows, (row) => row.matchId)
  const teamRows = db.select().from(matchTeams).where(inArray(matchTeams.matchId, newestMatchIds)).all()

  return newestMatchIds.flatMap((matchId) => {
    const rows = rowsByMatch.get(matchId)!
    // Squad's Team = the Team with the most Tracked Players (ties: the first listed, i.e. the Admin's).
    const playersPerTeam = Map.groupBy(rows, (row) => row.teamId)
    const squadTeamId = [...playersPerTeam].reduce((best, entry) => (entry[1].length > best[1].length ? entry : best))[0]
    const team = teamRows.find((teamRow) => teamRow.matchId === matchId && teamRow.teamId === squadTeamId)
    if (!team) return []
    return [{
      matchId,
      mapId: rows[0].mapId,
      startedAt: rows[0].startedAt,
      result: resultOf(team.won, team.roundsWon, team.roundsLost),
      roundsWon: team.roundsWon,
      roundsLost: team.roundsLost,
      squad: rows.map((row) => ({ puuid: row.puuid, riotId: row.riotId, agentId: row.agentId })),
    }]
  })
}
