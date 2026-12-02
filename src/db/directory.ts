import { and, desc, eq, inArray } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { matchFilter } from "./match-filter"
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

/** Cards plus form, Win%, today's result and rank for every active Tracked Player (Admin first). */
export function getDirectory(
  db: ReturnType<typeof openDatabase>["db"],
  nowMs: number,
  queueId: string = "competitive",
  seasonId: string | "all" | null = "all",
  newestSeasonId: string | null = null,
): DirectoryEntry[] {
  const cards = getTrackedPlayerCards(db, queueId, seasonId)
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
    .where(and(inArray(matchPlayers.puuid, puuids), matchFilter(queueId, seasonId)))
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
