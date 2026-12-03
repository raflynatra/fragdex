import { and, eq, inArray, sql } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { matchFilter } from "./match-filter"
import { kills, matches, matchPlayers, rounds } from "./schema"

type Db = ReturnType<typeof openDatabase>["db"]

/** A teammate killing your killer within this long after your death counts as a Trade (A-2). */
export const TRADE_WINDOW_MS = 3000

export interface KillEvent {
  roundNo: number
  timeMs: number
  killerPuuid: string | null
  victimPuuid: string | null
  assistantPuuids: string[] | null
}

/** Rounds (1..roundsPlayed) where `puuid` got a Kill, an Assist, survived, or was Traded; `teamPuuids` are the player's Team. */
export function countKastRounds(puuid: string, roundsPlayed: number, matchKills: KillEvent[], teamPuuids: ReadonlySet<string>): number {
  let kastRounds = 0
  for (let roundNo = 1; roundNo <= roundsPlayed; roundNo++) {
    const roundKills = matchKills.filter((kill) => kill.roundNo === roundNo)
    const death = roundKills.find((kill) => kill.victimPuuid === puuid)
    const isKastRound =
      roundKills.some((kill) => kill.killerPuuid === puuid || kill.assistantPuuids?.includes(puuid)) ||
      !death ||
      (death.killerPuuid !== null &&
        roundKills.some((kill) =>
          kill.victimPuuid === death.killerPuuid && kill.killerPuuid !== null && kill.killerPuuid !== puuid &&
          teamPuuids.has(kill.killerPuuid) && kill.timeMs >= death.timeMs && kill.timeMs - death.timeMs <= TRADE_WINDOW_MS))
    if (isKastRound) kastRounds++
  }
  return kastRounds
}

export interface OverviewStat {
  /** Over the whole filter; null on zero division (or no Match has a Performance Score). */
  value: number | null
  /** One point per Match, oldest first; Matches without a value are skipped. */
  series: number[]
}

export interface ProfileOverviewStats {
  acs: OverviewStat
  performanceScore: OverviewStat
  kd: OverviewStat
  adr: OverviewStat
  /** 0-100. */
  hsPercent: OverviewStat
  /** 0-100. */
  kast: OverviewStat
}

interface MatchTotals {
  rounds: number
  score: number
  kills: number
  deaths: number
  damage: number
  headshots: number
  shots: number
  kastRounds: number
  performanceScore: number | null
}

const ratio = (numerator: number, denominator: number, scale = 1) => (denominator > 0 ? (numerator / denominator) * scale : null)

function buildStat(allMatchTotals: MatchTotals[], pick: (totals: MatchTotals) => [number, number], scale = 1): OverviewStat {
  const sums = allMatchTotals.reduce<[number, number]>(
    ([numerator, denominator], totals) => { const [n, d] = pick(totals); return [numerator + n, denominator + d] }, [0, 0])
  return {
    value: ratio(sums[0], sums[1], scale),
    series: allMatchTotals.map((totals) => ratio(...pick(totals), scale)).filter((point) => point !== null),
  }
}

/** Overview stat cards for one player in `seasonId` (or "all"): totals summed over counted Matches, never mixing Modes; surrendered Matches divide by their real Rounds. */
export function getProfileOverviewStats(db: Db, puuid: string, queueId: string, seasonId: string | "all" | null): ProfileOverviewStats {
  const ownMatches = db.select({
    matchId: matches.matchId, rounds: matches.roundsPlayed, teamId: matchPlayers.teamId, score: matchPlayers.score,
    kills: matchPlayers.kills, deaths: matchPlayers.deaths, damage: matchPlayers.damageDealt, headshots: matchPlayers.headshots,
    bodyshots: matchPlayers.bodyshots, legshots: matchPlayers.legshots, performanceScore: matchPlayers.performanceScore,
  }).from(matchPlayers).innerJoin(matches, eq(matches.matchId, matchPlayers.matchId))
    .where(and(eq(matchPlayers.puuid, puuid), matchFilter(queueId, seasonId)))
    .orderBy(sql`${matches.startedAt} asc`).all()
  const matchIds = ownMatches.map((match) => match.matchId)
  const killsByMatch = Map.groupBy(matchIds.length ? db.select().from(kills).where(inArray(kills.matchId, matchIds)).all() : [], (kill) => kill.matchId)
  const teamByMatch = Map.groupBy(matchIds.length ? db.select({ matchId: matchPlayers.matchId, puuid: matchPlayers.puuid, teamId: matchPlayers.teamId })
    .from(matchPlayers).where(inArray(matchPlayers.matchId, matchIds)).all() : [], (row) => row.matchId)

  const allMatchTotals: MatchTotals[] = ownMatches.map((match) => {
    const teamPuuids = new Set((teamByMatch.get(match.matchId) ?? []).filter((row) => row.teamId === match.teamId).map((row) => row.puuid))
    return {
      rounds: match.rounds, score: match.score, kills: match.kills, deaths: match.deaths, damage: match.damage,
      headshots: match.headshots, shots: match.headshots + match.bodyshots + match.legshots,
      kastRounds: countKastRounds(puuid, match.rounds, killsByMatch.get(match.matchId) ?? [], teamPuuids),
      performanceScore: match.performanceScore,
    }
  })
  const withPerformance = allMatchTotals.filter((totals) => totals.performanceScore !== null)
  const performancePoints = withPerformance.map((totals) => totals.performanceScore!)
  return {
    acs: buildStat(allMatchTotals, (totals) => [totals.score, totals.rounds]),
    performanceScore: {
      value: performancePoints.length ? performancePoints.reduce((sum, point) => sum + point, 0) / performancePoints.length : null,
      series: performancePoints,
    },
    kd: buildStat(allMatchTotals, (totals) => [totals.kills, totals.deaths]),
    adr: buildStat(allMatchTotals, (totals) => [totals.damage, totals.rounds]),
    hsPercent: buildStat(allMatchTotals, (totals) => [totals.headshots, totals.shots], 100),
    kast: buildStat(allMatchTotals, (totals) => [totals.kastRounds, totals.rounds], 100),
  }
}

export interface RoundImpactStats {
  firstBloods: number
  clutchesWon: number
  /** Rounds with exactly 3, 4 or 5 Kills by the player. */
  multiKills: { threeK: number; fourK: number; fiveK: number }
}

/** Overview round impact strip: counts over counted Matches of the Mode and Act (Excluded Matches never count). */
export function getRoundImpactStats(db: Db, puuid: string, queueId: string, seasonId: string | "all" | null): RoundImpactStats {
  const matchIds = db.select({ matchId: matches.matchId }).from(matchPlayers).innerJoin(matches, eq(matches.matchId, matchPlayers.matchId))
    .where(and(eq(matchPlayers.puuid, puuid), matchFilter(queueId, seasonId))).all().map((match) => match.matchId)
  const stats: RoundImpactStats = { firstBloods: 0, clutchesWon: 0, multiKills: { threeK: 0, fourK: 0, fiveK: 0 } }
  if (!matchIds.length) return stats
  for (const round of db.select().from(rounds).where(inArray(rounds.matchId, matchIds)).all()) {
    if (round.firstBloodPuuid === puuid) stats.firstBloods++
    if (round.ceremony === "CeremonyClutch" && round.ceremonyPuuid === puuid) stats.clutchesWon++
  }
  const killsPerRound = new Map<string, number>()
  for (const kill of db.select().from(kills).where(and(inArray(kills.matchId, matchIds), eq(kills.killerPuuid, puuid))).all()) {
    const roundKey = `${kill.matchId}:${kill.roundNo}`
    killsPerRound.set(roundKey, (killsPerRound.get(roundKey) ?? 0) + 1)
  }
  for (const killCount of killsPerRound.values()) {
    if (killCount === 3) stats.multiKills.threeK++
    else if (killCount === 4) stats.multiKills.fourK++
    else if (killCount >= 5) stats.multiKills.fiveK++
  }
  return stats
}
