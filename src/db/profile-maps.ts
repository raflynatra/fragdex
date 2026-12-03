import { getContent } from "@/content/cache"
import { and, eq, inArray, isNotNull, lte } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { matchFilter } from "./match-filter"
import { matches, matchPlayers, matchTeams, rounds } from "./schema"

type Db = ReturnType<typeof openDatabase>["db"]

/** Regulation Rounds: 12 per half. Side is only derived inside them (overtime is not split). */
const REGULATION_ROUNDS = 24
const HALF_ROUNDS = 12

export interface SideRecord {
  roundsWon: number
  roundsPlayed: number
}

export interface MapStats {
  mapId: string
  matches: number
  /** Draws excluded; null on zero division. */
  winPercent: number | null
  acs: number | null
  /** Round win rate per side, 0-100; null when no Round of that side could be derived. */
  attackWinPercent: number | null
  defenseWinPercent: number | null
}

const ratio = (numerator: number, denominator: number, scale = 1) => (denominator > 0 ? (numerator / denominator) * scale : null)

/**
 * One entry per map `puuid` played in `seasonId` (or "all"), most played first (ties by map id). Excluded Matches never count.
 * Rounds store no side, so it is derived from plants: the planting Team attacks. Within a Match the first plant in Rounds 1-24
 * fixes who attacked the first half (Rounds 1-12; Teams swap for 13-24). Matches with no plant there, and overtime Rounds, have no side.
 */
export function getProfileMapStats(db: Db, puuid: string, queueId: string, seasonId: string | "all" | null): MapStats[] {
  const matchRows = db.select({
    matchId: matches.matchId, mapId: matches.mapId, roundsPlayed: matches.roundsPlayed, score: matchPlayers.score, teamId: matchPlayers.teamId,
    won: matchTeams.won, roundsWon: matchTeams.roundsWon, roundsLost: matchTeams.roundsLost,
  }).from(matchPlayers)
    .innerJoin(matches, eq(matches.matchId, matchPlayers.matchId))
    .innerJoin(matchTeams, and(eq(matchTeams.matchId, matchPlayers.matchId), eq(matchTeams.teamId, matchPlayers.teamId)))
    .where(and(eq(matchPlayers.puuid, puuid), matchFilter(queueId, seasonId), isNotNull(matches.mapId))).all()
  const matchIds = matchRows.map((row) => row.matchId)
  const roundsByMatch = Map.groupBy(matchIds.length
    ? db.select({ matchId: rounds.matchId, roundNo: rounds.roundNo, winningTeam: rounds.winningTeam, plantSite: rounds.plantSite, planterTeamId: matchPlayers.teamId })
      .from(rounds)
      .leftJoin(matchPlayers, and(eq(matchPlayers.matchId, rounds.matchId), eq(matchPlayers.puuid, rounds.planterPuuid)))
      .where(and(inArray(rounds.matchId, matchIds), lte(rounds.roundNo, REGULATION_ROUNDS))).all()
    : [], (round) => round.matchId)

  return [...Map.groupBy(matchRows, (row) => row.mapId!)]
    .map(([mapId, mapMatches]) => {
      const attack: SideRecord = { roundsWon: 0, roundsPlayed: 0 }
      const defense: SideRecord = { roundsWon: 0, roundsPlayed: 0 }
      for (const match of mapMatches) {
        const matchRounds = (roundsByMatch.get(match.matchId) ?? []).filter((round) => round.roundNo <= match.roundsPlayed)
        const firstPlant = matchRounds.filter((round) => round.planterTeamId).sort((first, second) => first.roundNo - second.roundNo)[0]
        if (!firstPlant) continue
        const attackedFirstHalf = (firstPlant.planterTeamId === match.teamId) === (firstPlant.roundNo <= HALF_ROUNDS)
        for (const round of matchRounds) {
          const record = (round.roundNo <= HALF_ROUNDS) === attackedFirstHalf ? attack : defense
          record.roundsPlayed++
          if (round.winningTeam === match.teamId) record.roundsWon++
        }
      }
      const wins = mapMatches.filter((row) => row.won && row.roundsWon !== row.roundsLost).length
      const losses = mapMatches.filter((row) => !row.won && row.roundsWon !== row.roundsLost).length
      return {
        mapId,
        matches: mapMatches.length,
        winPercent: ratio(wins, wins + losses, 100),
        acs: ratio(mapMatches.reduce((total, row) => total + row.score, 0), mapMatches.reduce((total, row) => total + row.roundsPlayed, 0)),
        attackWinPercent: ratio(attack.roundsWon, attack.roundsPlayed, 100),
        defenseWinPercent: ratio(defense.roundsWon, defense.roundsPlayed, 100),
      }
    })
    .sort((left, right) => right.matches - left.matches || (left.mapId < right.mapId ? -1 : 1))
}

export interface ProfileMap extends MapStats {
  /** Falls back to the raw map id when absent from the content cache. */
  name: string
  /** Small list icon (Top maps). */
  thumbnailUrl: string | null
  /** Splash art (Maps tiles). */
  splashUrl: string | null
}

/** Map stats joined with cached map art and names. */
export function getProfileMaps(db: Db, puuid: string, queueId: string, seasonId: string | "all" | null): ProfileMap[] {
  return getProfileMapStats(db, puuid, queueId, seasonId).map((stats) => {
    const row = getContent(db, "map", stats.mapId)
    return { ...stats, name: row?.name ?? stats.mapId, thumbnailUrl: row?.iconUrl ?? null, splashUrl: row?.imageUrl ?? null }
  })
}
