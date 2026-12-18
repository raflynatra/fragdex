import { inArray, sql } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { getMainAgentIds } from "@/content/cache"
import { players } from "./schema"
import { playerMatchFilter } from "./match-filter"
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
export function getRecords(db: ReturnType<typeof openDatabase>["db"], trackedPuuids: string[], queueId: string = "competitive"): SquadRecords {
  // Raw SQL, not the query builder: one row per Tracked Player Match, and the builder's per-column mapping dominated the time.
  // first_bloods is stored at ingest; Matches not filled yet count their First Blood Rounds.
  const playerRows = db.all<{
    puuid: string; riotId: string; matchId: string; kills: number; score: number; roundsPlayed: number; won: number; roundsWon: number
    roundsLost: number; rrChange: number | null; startedAt: number; mapId: string | null; firstBloods: number
  }>(sql`
    select match_players.puuid as puuid, players.riot_id as riotId, match_players.match_id as matchId, match_players.kills as kills,
      match_players.score as score, matches.rounds_played as roundsPlayed, match_teams.won as won, match_teams.rounds_won as roundsWon,
      match_teams.rounds_lost as roundsLost, mmr_history.rr_change as rrChange, matches.started_at as startedAt, matches.map_id as mapId,
      coalesce(match_players.first_bloods, (select count(*) from rounds where rounds.match_id = match_players.match_id and rounds.first_blood_puuid = match_players.puuid)) as firstBloods
    from match_players
      join players on players.puuid = match_players.puuid and ${inArray(players.puuid, trackedPuuids)}
      join matches on matches.match_id = match_players.match_id
      join match_teams on match_teams.match_id = match_players.match_id and match_teams.team_id = match_players.team_id
      left join mmr_history on mmr_history.match_id = match_players.match_id and mmr_history.puuid = match_players.puuid and mmr_history.rr_change is not null
    where ${playerMatchFilter(queueId, "all")}
    order by matches.started_at asc, matches.match_id asc`)

  const mainAgentIds = getMainAgentIds(db, "all", queueId, [...new Set(playerRows.map((row) => row.puuid))])
  const records: SquadRecords = { mostKills: null, highestAcs: null, mostFirstBloods: null, bestDayRr: null, longestWinStreak: null }
  const streaks = new Map<string, number>()
  const days = new Map<string, { total: number; top: SquadRecord }>()

  for (const row of playerRows) {
    const base = { puuid: row.puuid, riotId: row.riotId, agentId: mainAgentIds.get(row.puuid) ?? null, matchId: row.matchId, mapId: row.mapId, startedAt: row.startedAt }
    records.mostKills = best(records.mostKills, { ...base, value: row.kills })
    if (row.roundsPlayed > 0) records.highestAcs = best(records.highestAcs, { ...base, value: row.score / row.roundsPlayed })
    records.mostFirstBloods = best(records.mostFirstBloods, { ...base, value: row.firstBloods })

    const streak = resultOf(row.won === 1, row.roundsWon, row.roundsLost) === "W" ? (streaks.get(row.puuid) ?? 0) + 1 : 0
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
