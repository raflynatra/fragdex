import { and, desc, eq, inArray, sql } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { playerMatchFilter } from "./match-filter"
import { matches, matchPlayers, matchTeams, mmrHistory } from "./schema"
import { getTrackedPlayerCards, type TrackedPlayerCard } from "./stats"
import { isToday, resultOf, winPercent, type MatchResult } from "@/lib/directory"

export interface DirectoryEntry extends TrackedPlayerCard {
  wins: number
  losses: number
  draws: number
  /** W / (W + L), draws excluded; null with no decided Match. */
  winPercent: number | null
  /** Newest first, at most 10. */
  lastTen: MatchResult[]
  lastPlayedAt: number | null
  /** Set when the player has a counted Match today; `rrChange` is null when no MMR data covers them. */
  today: { wins: number; losses: number; rrChange: number | null } | null
  /** Current rank (latest MMR row) or, for a past Act, the peak tier reached in it. */
  rank: { tierId: number; rr: number | null; isPeak: boolean } | null
}

const LAST_PIPS = 10
// Wider than any calendar day, so every Match isToday can accept is inside it.
const TODAY_LOOKBACK_MS = 2 * 24 * 60 * 60 * 1000

/** Win% of each Tracked Player in `puuids` as the Directory computes it (draws excluded), without loading every Match (Awards and Squad Standing rank on it). */
export function getWinPercents(db: ReturnType<typeof openDatabase>["db"], puuids: string[], queueId: string, seasonId: string | "all" | null): Map<string, number | null> {
  const decided = sql`${matchTeams.roundsWon} <> ${matchTeams.roundsLost}`
  const rows = db.select({
    puuid: matchPlayers.puuid,
    wins: sql<number>`coalesce(sum(${matchTeams.won} and ${decided}), 0)`,
    losses: sql<number>`coalesce(sum(not ${matchTeams.won} and ${decided}), 0)`,
  }).from(matchPlayers)
    .innerJoin(matches, eq(matches.matchId, matchPlayers.matchId))
    .innerJoin(matchTeams, and(eq(matchTeams.matchId, matchPlayers.matchId), eq(matchTeams.teamId, matchPlayers.teamId)))
    .where(and(inArray(matchPlayers.puuid, puuids), playerMatchFilter(queueId, seasonId)))
    .groupBy(matchPlayers.puuid).all()
  return new Map(rows.map((row) => [row.puuid, winPercent(row.wins, row.losses)]))
}

/** Cards plus form, Win%, today's result and rank for every active Tracked Player (Admin first). */
export function getDirectory(
  db: ReturnType<typeof openDatabase>["db"],
  trackedPuuids: string[],
  nowMs: number,
  queueId: string = "competitive",
  seasonId: string | "all" | null = "all",
  newestSeasonId: string | null = null,
): DirectoryEntry[] {
  const cards = getTrackedPlayerCards(db, trackedPuuids, queueId, seasonId)
  if (cards.length === 0) return []
  const puuids = cards.map((card) => card.puuid)
  // Raw SQL, not the query builder: 30k rows for ~10 players, and the builder's per-column mapping cost as much as the query.
  // Only today's result reads RR, so only recent rows look it up: joining mmr_history for every Match is costly.
  const playedMatches = db.all<{ puuid: string; startedAt: number; tierId: number | null; won: number; roundsWon: number; roundsLost: number; rrChange: number | null }>(sql`
    select ${matchPlayers.puuid} as puuid, ${matches.startedAt} as startedAt, ${matchPlayers.tierId} as tierId,
      ${matchTeams.won} as won, ${matchTeams.roundsWon} as roundsWon, ${matchTeams.roundsLost} as roundsLost,
      case when ${matches.startedAt} >= ${nowMs - TODAY_LOOKBACK_MS} then (select ${mmrHistory.rrChange} from ${mmrHistory} where ${mmrHistory.puuid} = ${matchPlayers.puuid} and ${mmrHistory.matchId} = ${matchPlayers.matchId}) end as rrChange
    from ${matchPlayers}
      inner join ${matches} on ${matches.matchId} = ${matchPlayers.matchId}
      inner join ${matchTeams} on ${matchTeams.matchId} = ${matchPlayers.matchId} and ${matchTeams.teamId} = ${matchPlayers.teamId}
    where ${and(inArray(matchPlayers.puuid, puuids), playerMatchFilter(queueId, seasonId))}
    order by ${matches.startedAt} desc`)
  const matchesByPuuid = Map.groupBy(playedMatches, (match) => match.puuid)
  const isPastAct = seasonId !== "all" && seasonId !== newestSeasonId

  return cards.map((card) => {
    const ownMatches = matchesByPuuid.get(card.puuid) ?? []
    const results = ownMatches.map((match) => resultOf(Boolean(match.won), match.roundsWon, match.roundsLost))
    const wins = results.filter((result) => result === "W").length
    const losses = results.filter((result) => result === "L").length
    // The lookback test first: isToday builds two Dates, too slow to run on every Match.
    const todayMatches = ownMatches.filter((match) => match.startedAt >= nowMs - TODAY_LOOKBACK_MS && isToday(match.startedAt, nowMs))
    const todayRrRows = todayMatches.filter((match) => match.rrChange !== null)

    let rank: DirectoryEntry["rank"] = null
    if (isPastAct) {
      const peakTierId = Math.max(0, ...ownMatches.map((match) => match.tierId ?? 0))
      if (peakTierId > 0) rank = { tierId: peakTierId, rr: null, isPeak: true }
    } else {
      const latestRating = db.select({ tierId: mmrHistory.tierId, rr: mmrHistory.rr }).from(mmrHistory)
        .where(eq(mmrHistory.puuid, card.puuid)).orderBy(desc(mmrHistory.date)).get()
      if (latestRating?.tierId) rank = { tierId: latestRating.tierId, rr: latestRating.rr, isPeak: false }
    }

    return {
      ...card,
      wins,
      losses,
      draws: results.length - wins - losses,
      winPercent: winPercent(wins, losses),
      lastTen: results.slice(0, LAST_PIPS),
      lastPlayedAt: ownMatches[0]?.startedAt ?? null,
      today: todayMatches.length === 0 ? null : {
        wins: todayMatches.filter((match) => resultOf(Boolean(match.won), match.roundsWon, match.roundsLost) === "W").length,
        losses: todayMatches.filter((match) => resultOf(Boolean(match.won), match.roundsWon, match.roundsLost) === "L").length,
        rrChange: todayRrRows.length === 0 ? null : todayRrRows.reduce((sum, match) => sum + match.rrChange!, 0),
      },
      rank,
    }
  })
}
