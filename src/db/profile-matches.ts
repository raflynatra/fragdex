import { and, desc, eq, inArray, isNotNull, ne } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { playerMatchFilter } from "./match-filter"
import { matches, matchPlayers, matchTeams, mmrHistory, players } from "./schema"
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
  kills: number
  deaths: number
  assists: number
  /** Damage per Round; null when no Round was played. */
  adr: number | null
  /** Headshot percentage of all shots; null when no shots were landed. */
  hsPercent: number | null
  /** The player was the Match MVP. */
  isMvp: boolean
  /** Active Tracked Players in the same Party (agent they played), excluding the player. */
  partyTeammates: { puuid: string; agentId: string | null }[]
  /** Tracked RR change; null for Matches played before tracking began (Q6). */
  rrChange: number | null
}

/** Counted Matches of `puuid` in the Mode and Act, newest first (Excluded Matches never appear). */
export function getProfileMatches(db: ReturnType<typeof openDatabase>["db"], trackedPuuids: string[], puuid: string, queueId: string, seasonId: string | "all" | null, limit?: number, mapId?: string): ProfileMatch[] {
  const query = db
    .select({
      matchId: matches.matchId, mapId: matches.mapId, agentId: matchPlayers.agentId, startedAt: matches.startedAt, roundsPlayed: matches.roundsPlayed,
      score: matchPlayers.score, won: matchTeams.won, roundsWon: matchTeams.roundsWon, roundsLost: matchTeams.roundsLost, rrChange: mmrHistory.rrChange,
      kills: matchPlayers.kills, deaths: matchPlayers.deaths, assists: matchPlayers.assists, damageDealt: matchPlayers.damageDealt,
      headshots: matchPlayers.headshots, bodyshots: matchPlayers.bodyshots, legshots: matchPlayers.legshots, mvpPuuid: matches.mvpPuuid, partyId: matchPlayers.partyId,
    })
    .from(matchPlayers)
    .innerJoin(matches, eq(matches.matchId, matchPlayers.matchId))
    .innerJoin(matchTeams, and(eq(matchTeams.matchId, matchPlayers.matchId), eq(matchTeams.teamId, matchPlayers.teamId)))
    .leftJoin(mmrHistory, and(eq(mmrHistory.matchId, matchPlayers.matchId), eq(mmrHistory.puuid, matchPlayers.puuid), isNotNull(mmrHistory.rrChange)))
    .where(and(eq(matchPlayers.puuid, puuid), playerMatchFilter(queueId, seasonId), mapId ? eq(matches.mapId, mapId) : undefined))
    .orderBy(desc(matches.startedAt), desc(matches.matchId))
  const rows = (limit ? query.limit(limit) : query).all()
  const partyRows = rows.length
    ? db.select({ matchId: matchPlayers.matchId, partyId: matchPlayers.partyId, puuid: matchPlayers.puuid, agentId: matchPlayers.agentId }).from(matchPlayers)
        .innerJoin(players, and(eq(players.puuid, matchPlayers.puuid), inArray(players.puuid, trackedPuuids)))
        .where(and(inArray(matchPlayers.matchId, rows.map((row) => row.matchId)), ne(matchPlayers.puuid, puuid), isNotNull(matchPlayers.partyId))).all()
    : []
  // Grouped once: filtering every Party row for every Match is quadratic in the Match count.
  const partyRowsByMatch = Map.groupBy(partyRows, (partyRow) => partyRow.matchId)
  return rows.map((row) => ({
    matchId: row.matchId, mapId: row.mapId, agentId: row.agentId, startedAt: row.startedAt,
    result: resultOf(row.won, row.roundsWon, row.roundsLost), roundsWon: row.roundsWon, roundsLost: row.roundsLost,
    acs: row.roundsPlayed > 0 ? row.score / row.roundsPlayed : null, rrChange: row.rrChange,
    kills: row.kills, deaths: row.deaths, assists: row.assists,
    adr: row.roundsPlayed > 0 ? row.damageDealt / row.roundsPlayed : null,
    hsPercent: row.headshots + row.bodyshots + row.legshots > 0 ? (row.headshots * 100) / (row.headshots + row.bodyshots + row.legshots) : null,
    isMvp: row.mvpPuuid === puuid,
    partyTeammates: row.partyId ? (partyRowsByMatch.get(row.matchId) ?? []).filter((partyRow) => partyRow.partyId === row.partyId).map((partyRow) => ({ puuid: partyRow.puuid, agentId: partyRow.agentId })) : [],
  }))
}
