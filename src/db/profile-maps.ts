import { getContent } from "@/content/cache"
import { and, eq, inArray, isNotNull } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { matchFilter } from "./match-filter"
import { matches, matchPlayers, matchTeams, rounds } from "./schema"

type Db = ReturnType<typeof openDatabase>["db"]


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
 * The side comes from each Round's stored `winning_team_role`: a Team won as attacker or defender, so the other Team
 * played the opposite side. Rounds without a role (not yet re-normalized, or "None") have no side.
 * Per-Match side totals are stored on `match_players`; only Matches without them yet are derived from `rounds`.
 */
export function getProfileMapStats(db: Db, puuid: string, queueId: string, seasonId: string | "all" | null): MapStats[] {
  const matchRows = db.select({
    matchId: matches.matchId, mapId: matches.mapId, roundsPlayed: matches.roundsPlayed, score: matchPlayers.score, teamId: matchPlayers.teamId,
    won: matchTeams.won, roundsWon: matchTeams.roundsWon, roundsLost: matchTeams.roundsLost,
    storedFacts: matchPlayers.kastRounds, attackRoundsWon: matchPlayers.attackRoundsWon, attackRoundsPlayed: matchPlayers.attackRoundsPlayed,
    defenseRoundsWon: matchPlayers.defenseRoundsWon, defenseRoundsPlayed: matchPlayers.defenseRoundsPlayed,
  }).from(matchPlayers)
    .innerJoin(matches, eq(matches.matchId, matchPlayers.matchId))
    .innerJoin(matchTeams, and(eq(matchTeams.matchId, matchPlayers.matchId), eq(matchTeams.teamId, matchPlayers.teamId)))
    .where(and(eq(matchPlayers.puuid, puuid), matchFilter(queueId, seasonId), isNotNull(matches.mapId))).all()
  const matchIds = matchRows.filter((row) => row.storedFacts === null).map((row) => row.matchId)
  const roundsByMatch = Map.groupBy(matchIds.length
    ? db.select({ matchId: rounds.matchId, winningTeam: rounds.winningTeam, winningTeamRole: rounds.winningTeamRole })
      .from(rounds).where(inArray(rounds.matchId, matchIds)).all()
    : [], (round) => round.matchId)

  return [...Map.groupBy(matchRows, (row) => row.mapId!)]
    .map(([mapId, mapMatches]) => {
      const attack: SideRecord = { roundsWon: 0, roundsPlayed: 0 }
      const defense: SideRecord = { roundsWon: 0, roundsPlayed: 0 }
      for (const match of mapMatches) {
        if (match.storedFacts !== null) {
          attack.roundsWon += match.attackRoundsWon ?? 0
          attack.roundsPlayed += match.attackRoundsPlayed ?? 0
          defense.roundsWon += match.defenseRoundsWon ?? 0
          defense.roundsPlayed += match.defenseRoundsPlayed ?? 0
          continue
        }
        for (const round of roundsByMatch.get(match.matchId) ?? []) {
          if (round.winningTeamRole !== "Attacker" && round.winningTeamRole !== "Defender") continue
          const wonRound = round.winningTeam === match.teamId
          const record = wonRound === (round.winningTeamRole === "Attacker") ? attack : defense
          record.roundsPlayed++
          if (wonRound) record.roundsWon++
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
