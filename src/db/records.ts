import { and, asc, eq, isNotNull, sql } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { getMainAgentIds } from "@/content/cache"
import { countedMatches } from "./match-filter"
import { matches, matchPlayers, matchTeams, mmrHistory, players, rounds } from "./schema"
import { resultOf } from "@/lib/directory"

export interface SquadRecord {
  puuid: string
  riotId: string
  /** The holder's main agent across all Acts (null when none); resolve art with getContent(db, "agent", agentId). */
  agentId: string | null
  matchId: string
  mapId: string | null
  startedAt: number
  value: number
}

export interface SquadRecords {
  mostKills: SquadRecord | null
  highestAcs: SquadRecord | null
  mostFirstBloods: SquadRecord | null
  /** Net RR over one local day, tracked RR only; `matchId` is the day's biggest single gain. */
  bestDayRr: SquadRecord | null
  /** Consecutive wins of one player (a draw or loss ends it); `matchId` is the streak's last win. */
  longestWinStreak: SquadRecord | null
}

/** Keep the first candidate on ties (callers feed oldest first). */
function best(current: SquadRecord | null, candidate: SquadRecord): SquadRecord {
  return current === null || candidate.value > current.value ? candidate : current
}

/**
 * All-time Records of active Tracked Players in `queueId` (Excluded Matches never count).
 * Biggest Clutch is not here: clutch size (1vX) derivation is still open (Q-clutch).
 */
export function getRecords(db: ReturnType<typeof openDatabase>["db"], queueId: string = "competitive"): SquadRecords {
  const playerRows = db
    .select({
      puuid: matchPlayers.puuid,
      riotId: players.riotId,
      matchId: matchPlayers.matchId,
      kills: matchPlayers.kills,
      score: matchPlayers.score,
      roundsPlayed: matches.roundsPlayed,
      won: matchTeams.won,
      roundsWon: matchTeams.roundsWon,
      roundsLost: matchTeams.roundsLost,
      rrChange: mmrHistory.rrChange,
      startedAt: matches.startedAt,
      mapId: matches.mapId,
      firstBloods: sql<number>`(select count(*) from ${rounds} where ${rounds.matchId} = ${matchPlayers.matchId} and ${rounds.firstBloodPuuid} = ${matchPlayers.puuid})`,
    })
    .from(matchPlayers)
    .innerJoin(players, and(eq(players.puuid, matchPlayers.puuid), eq(players.status, "active")))
    .innerJoin(matches, eq(matches.matchId, matchPlayers.matchId))
    .innerJoin(matchTeams, and(eq(matchTeams.matchId, matchPlayers.matchId), eq(matchTeams.teamId, matchPlayers.teamId)))
    .leftJoin(mmrHistory, and(eq(mmrHistory.matchId, matchPlayers.matchId), eq(mmrHistory.puuid, matchPlayers.puuid), isNotNull(mmrHistory.rrChange)))
    .where(countedMatches(queueId))
    .orderBy(asc(matches.startedAt), asc(matches.matchId))
    .all()

  const mainAgentIds = getMainAgentIds(db, "all", queueId)
  const records: SquadRecords = { mostKills: null, highestAcs: null, mostFirstBloods: null, bestDayRr: null, longestWinStreak: null }
  const streaks = new Map<string, number>()
  const days = new Map<string, { total: number; top: SquadRecord }>()

  for (const row of playerRows) {
    const base = { puuid: row.puuid, riotId: row.riotId, agentId: mainAgentIds.get(row.puuid) ?? null, matchId: row.matchId, mapId: row.mapId, startedAt: row.startedAt }
    records.mostKills = best(records.mostKills, { ...base, value: row.kills })
    if (row.roundsPlayed > 0) records.highestAcs = best(records.highestAcs, { ...base, value: row.score / row.roundsPlayed })
    records.mostFirstBloods = best(records.mostFirstBloods, { ...base, value: row.firstBloods })

    const streak = resultOf(row.won, row.roundsWon, row.roundsLost) === "W" ? (streaks.get(row.puuid) ?? 0) + 1 : 0
    streaks.set(row.puuid, streak)
    if (streak > 0) records.longestWinStreak = best(records.longestWinStreak, { ...base, value: streak })

    if (row.rrChange !== null) {
      const dayKey = `${row.puuid}|${new Date(row.startedAt).toDateString()}`
      const day = days.get(dayKey)
      const entry = { ...base, value: row.rrChange }
      days.set(dayKey, { total: (day?.total ?? 0) + row.rrChange, top: day && day.top.value >= row.rrChange ? day.top : entry })
    }
  }
  for (const day of days.values()) records.bestDayRr = best(records.bestDayRr, { ...day.top, value: day.total })
  // A day with no positive net RR is not a record.
  if (records.bestDayRr && records.bestDayRr.value <= 0) records.bestDayRr = null
  return records
}
