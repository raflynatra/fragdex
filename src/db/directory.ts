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
  const playedMatches = db
    .select({
      puuid: matchPlayers.puuid,
      startedAt: matches.startedAt,
      tierId: matchPlayers.tierId,
      won: matchTeams.won,
      roundsWon: matchTeams.roundsWon,
      roundsLost: matchTeams.roundsLost,
      rrChange: mmrHistory.rrChange,
    })
    .from(matchPlayers)
    .innerJoin(matches, eq(matches.matchId, matchPlayers.matchId))
    .innerJoin(matchTeams, and(eq(matchTeams.matchId, matchPlayers.matchId), eq(matchTeams.teamId, matchPlayers.teamId)))
    .leftJoin(mmrHistory, and(eq(mmrHistory.matchId, matchPlayers.matchId), eq(mmrHistory.puuid, matchPlayers.puuid)))
    .where(and(inArray(matchPlayers.puuid, puuids), playerMatchFilter(queueId, seasonId)))
    .orderBy(desc(matches.startedAt))
    .all()
  const isPastAct = seasonId !== "all" && seasonId !== newestSeasonId

  return cards.map((card) => {
    const ownMatches = playedMatches.filter((match) => match.puuid === card.puuid)
    const results = ownMatches.map((match) => resultOf(match.won, match.roundsWon, match.roundsLost))
    const wins = results.filter((result) => result === "W").length
    const losses = results.filter((result) => result === "L").length
    const todayMatches = ownMatches.filter((match) => isToday(match.startedAt, nowMs))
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
        wins: todayMatches.filter((match) => resultOf(match.won, match.roundsWon, match.roundsLost) === "W").length,
        losses: todayMatches.filter((match) => resultOf(match.won, match.roundsWon, match.roundsLost) === "L").length,
        rrChange: todayRrRows.length === 0 ? null : todayRrRows.reduce((sum, match) => sum + match.rrChange!, 0),
      },
      rank,
    }
  })
}
