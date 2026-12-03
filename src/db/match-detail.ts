import { asc, eq } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { kills, matchPlayers, matches, matchTeams, mmrHistory, players, rounds } from "./schema"

type Db = ReturnType<typeof openDatabase>["db"]

export interface MatchDetailPlayer {
  puuid: string
  riotId: string
  teamId: string
  agentId: string | null
  tierId: number | null
  /** Active Tracked Player: the row is tinted and linked. */
  isTracked: boolean
  isMatchMvp: boolean
  isTeamMvp: boolean
  score: number
  acs: number | null
  performanceScore: number | null
  kills: number
  deaths: number
  assists: number
  /** kills - deaths */
  plusMinus: number
  kd: number | null
  adr: number | null
  hsPercent: number | null
  firstBloods: number
  firstDeaths: number
  /** Rounds with 3 or more kills. */
  multiKills: number
  /** Rounds in which the player got at least one kill. */
  killRounds: number
  /** RR change for this Match (Tracked Players only); null when unknown (no mmr_history row). */
  rrChange: number | null
}

export interface MatchDetailTeam {
  teamId: string
  roundsWon: number
  roundsLost: number
  won: boolean
  /** Mean tier id of the players with a rank; null when none is ranked. */
  averageTierId: number | null
  players: MatchDetailPlayer[]
}

export interface MatchDetail {
  matchId: string
  queueId: string
  mapId: string | null
  startedAt: number
  lengthMs: number | null
  roundsPlayed: number
  /** Excluded Match (custom game or Remake): shown, but counts toward no stat. */
  isExcluded: boolean
  /** Squad's Team first (the Team with the most Tracked Players, else the first one). */
  teams: [MatchDetailTeam, MatchDetailTeam]
  /** Tracked Players in the Match, best ACS first. */
  squad: MatchDetailPlayer[]
}

const ratio = (numerator: number, denominator: number) => (denominator > 0 ? numerator / denominator : null)

/** One Match for `/m/[matchId]`; null when unknown or not derived (non-2-Team Matches stay raw only). */
export function getMatchDetail(db: Db, matchId: string): MatchDetail | null {
  const match = db.select().from(matches).where(eq(matches.matchId, matchId)).get()
  if (!match) return null
  const teamRows = db.select().from(matchTeams).where(eq(matchTeams.matchId, matchId)).orderBy(asc(matchTeams.teamId)).all()
  if (teamRows.length !== 2) return null

  const playerRows = db.select().from(matchPlayers).where(eq(matchPlayers.matchId, matchId)).all()
  const activeTrackedPuuids = new Set(
    db.select({ puuid: players.puuid }).from(players).where(eq(players.status, "active")).all()
      .map((trackedRow) => trackedRow.puuid),
  )
  const rrByPuuid = new Map(
    db.select({ puuid: mmrHistory.puuid, rrChange: mmrHistory.rrChange }).from(mmrHistory)
      .where(eq(mmrHistory.matchId, matchId)).all().map((mmrRow) => [mmrRow.puuid, mmrRow.rrChange]),
  )

  const roundRows = db.select().from(rounds).where(eq(rounds.matchId, matchId)).all()
  const killRows = db.select().from(kills).where(eq(kills.matchId, matchId)).orderBy(asc(kills.roundNo), asc(kills.timeMs), asc(kills.id)).all()
  const firstBloods = new Map<string, number>()
  for (const roundRow of roundRows) {
    if (roundRow.firstBloodPuuid) firstBloods.set(roundRow.firstBloodPuuid, (firstBloods.get(roundRow.firstBloodPuuid) ?? 0) + 1)
  }
  const firstDeaths = new Map<string, number>()
  const killsByRoundAndKiller = new Map<string, number>() // `${roundNo}:${puuid}`
  const seenRounds = new Set<number>()
  for (const killRow of killRows) {
    if (!seenRounds.has(killRow.roundNo)) { // earliest kill of the Round: its victim is the First Death
      seenRounds.add(killRow.roundNo)
      if (killRow.victimPuuid) firstDeaths.set(killRow.victimPuuid, (firstDeaths.get(killRow.victimPuuid) ?? 0) + 1)
    }
    if (killRow.killerPuuid) {
      const key = `${killRow.roundNo}:${killRow.killerPuuid}`
      killsByRoundAndKiller.set(key, (killsByRoundAndKiller.get(key) ?? 0) + 1)
    }
  }
  const multiKills = new Map<string, number>()
  const killRounds = new Map<string, number>()
  for (const [key, killCount] of killsByRoundAndKiller) {
    const killerPuuid = key.slice(key.indexOf(":") + 1)
    killRounds.set(killerPuuid, (killRounds.get(killerPuuid) ?? 0) + 1)
    if (killCount < 3) continue
    multiKills.set(killerPuuid, (multiKills.get(killerPuuid) ?? 0) + 1)
  }

  const teamMvpByTeam = new Map(teamRows.map((teamRow) => [teamRow.teamId, teamRow.mvpPuuid]))
  const toDetailPlayer = (playerRow: (typeof playerRows)[number]): MatchDetailPlayer => {
    const shots = playerRow.headshots + playerRow.bodyshots + playerRow.legshots
    const isTracked = activeTrackedPuuids.has(playerRow.puuid)
    return {
      puuid: playerRow.puuid,
      riotId: playerRow.riotId,
      teamId: playerRow.teamId,
      agentId: playerRow.agentId,
      tierId: playerRow.tierId,
      isTracked,
      isMatchMvp: match.mvpPuuid === playerRow.puuid,
      isTeamMvp: teamMvpByTeam.get(playerRow.teamId) === playerRow.puuid,
      score: playerRow.score,
      acs: ratio(playerRow.score, match.roundsPlayed),
      performanceScore: playerRow.performanceScore,
      kills: playerRow.kills,
      deaths: playerRow.deaths,
      assists: playerRow.assists,
      plusMinus: playerRow.kills - playerRow.deaths,
      kd: ratio(playerRow.kills, playerRow.deaths),
      adr: ratio(playerRow.damageDealt, match.roundsPlayed),
      hsPercent: ratio(playerRow.headshots * 100, shots),
      firstBloods: firstBloods.get(playerRow.puuid) ?? 0,
      firstDeaths: firstDeaths.get(playerRow.puuid) ?? 0,
      multiKills: multiKills.get(playerRow.puuid) ?? 0,
      killRounds: killRounds.get(playerRow.puuid) ?? 0,
      rrChange: isTracked ? (rrByPuuid.get(playerRow.puuid) ?? null) : null,
    }
  }
  const allPlayers = playerRows.map(toDetailPlayer).sort((first, second) => (second.acs ?? -1) - (first.acs ?? -1))

  const teams = teamRows.map((teamRow): MatchDetailTeam => {
    const teamPlayers = allPlayers.filter((teamPlayer) => teamPlayer.teamId === teamRow.teamId)
    const rankedTierIds = teamPlayers.map((teamPlayer) => teamPlayer.tierId).filter((tierId): tierId is number => !!tierId)
    return {
      teamId: teamRow.teamId,
      roundsWon: teamRow.roundsWon,
      roundsLost: teamRow.roundsLost,
      won: teamRow.won,
      averageTierId: rankedTierIds.length ? Math.round(rankedTierIds.reduce((sum, tierId) => sum + tierId, 0) / rankedTierIds.length) : null,
      players: teamPlayers,
    }
  })
  const trackedCount = (team: MatchDetailTeam) => team.players.filter((teamPlayer) => teamPlayer.isTracked).length
  if (trackedCount(teams[1]) > trackedCount(teams[0])) teams.reverse()

  return {
    matchId: match.matchId,
    queueId: match.queueId,
    mapId: match.mapId,
    startedAt: match.startedAt,
    lengthMs: match.lengthMs,
    roundsPlayed: match.roundsPlayed,
    isExcluded: match.isCustom || match.isRemake,
    teams: teams as [MatchDetailTeam, MatchDetailTeam],
    squad: allPlayers.filter((squadPlayer) => squadPlayer.isTracked),
  }
}
