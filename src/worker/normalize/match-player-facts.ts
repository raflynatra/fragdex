import { and, asc, eq, isNull } from "drizzle-orm"
import { countClutchesPlayed, countKastRounds, type KillEvent } from "@/db/profile-stats"
import { kills, matches, matchPlayers, rounds } from "@/db/schema"
import type { Database } from "./raw-store"

export interface MatchPlayerFacts {
  kastRounds: number
  clutchesPlayed: number
  clutchesWon: number
  firstBloods: number
  firstDeaths: number
  threeKills: number
  fourKills: number
  fiveKills: number
  attackRoundsWon: number
  attackRoundsPlayed: number
  defenseRoundsWon: number
  defenseRoundsPlayed: number
}

interface RosterEntry { puuid: string; teamId: string }
interface RoundRow { ceremony: string | null; ceremonyPuuid: string | null; firstBloodPuuid: string | null; winningTeam: string | null; winningTeamRole: string | null }

/**
 * Per-player round facts of one Match, the pure reference the stats queries SUM (NFR-4). `matchKills` must be in timeline order
 * (time, then insertion). Definitions are the ones in profile-stats.ts (KAST, Clutches played) and the F04 Round impact strip.
 */
export function computeMatchPlayerFacts(roster: RosterEntry[], roundsPlayed: number, matchKills: KillEvent[], matchRounds: RoundRow[]): Map<string, MatchPlayerFacts> {
  const teamOf = new Map(roster.map((member) => [member.puuid, member.teamId]))
  const firstKillByRound = new Map<number, KillEvent>() // earliest Kill of each Round, over every stored Kill
  const opponentKillCounts = new Map<string, number>() // `${killer}|${round}` -> Kills on opponents (self-kills and team kills excluded)
  for (const kill of matchKills) {
    if (!firstKillByRound.has(kill.roundNo)) firstKillByRound.set(kill.roundNo, kill)
    const victimTeam = kill.victimPuuid ? teamOf.get(kill.victimPuuid) : undefined
    if (kill.killerPuuid && kill.victimPuuid && (victimTeam === undefined || victimTeam !== teamOf.get(kill.killerPuuid))) {
      const key = `${kill.killerPuuid}|${kill.roundNo}`
      opponentKillCounts.set(key, (opponentKillCounts.get(key) ?? 0) + 1)
    }
  }
  const firstDeathPuuids = [...firstKillByRound.values()].map((kill) => kill.victimPuuid)
  return new Map(roster.map(({ puuid, teamId }) => {
    const teamPuuids = new Set(roster.filter((member) => member.teamId === teamId).map((member) => member.puuid))
    const opponentPuuids = new Set(roster.filter((member) => member.teamId !== teamId).map((member) => member.puuid))
    // The winner of a Round played Attacker or Defender; the other Team played the opposite side. Rounds without a role have no side.
    const sideRounds = matchRounds.filter((round) => round.winningTeamRole === "Attacker" || round.winningTeamRole === "Defender")
    const attackRounds = sideRounds.filter((round) => (round.winningTeam === teamId) === (round.winningTeamRole === "Attacker"))
    const defenseRounds = sideRounds.filter((round) => (round.winningTeam === teamId) !== (round.winningTeamRole === "Attacker"))
    const killCounts = [...opponentKillCounts].filter(([key]) => key.startsWith(`${puuid}|`)).map(([, killCount]) => killCount)
    return [puuid, {
      kastRounds: countKastRounds(puuid, roundsPlayed, matchKills, teamPuuids),
      clutchesPlayed: countClutchesPlayed(puuid, roundsPlayed, matchKills, teamPuuids, opponentPuuids),
      clutchesWon: matchRounds.filter((round) => round.ceremony === "CeremonyClutch" && round.ceremonyPuuid === puuid).length,
      firstBloods: matchRounds.filter((round) => round.firstBloodPuuid === puuid).length,
      firstDeaths: firstDeathPuuids.filter((victimPuuid) => victimPuuid === puuid).length,
      threeKills: killCounts.filter((killCount) => killCount === 3).length,
      fourKills: killCounts.filter((killCount) => killCount === 4).length,
      fiveKills: killCounts.filter((killCount) => killCount >= 5).length,
      attackRoundsWon: attackRounds.filter((round) => round.winningTeam === teamId).length,
      attackRoundsPlayed: attackRounds.length,
      defenseRoundsWon: defenseRounds.filter((round) => round.winningTeam === teamId).length,
      defenseRoundsPlayed: defenseRounds.length,
    }]
  }))
}

/** Computes and stores the round facts of every player of a derived Match from its `kills` and `rounds` rows. Idempotent. */
export function fillMatchPlayerFacts(db: Database, matchId: string) {
  const match = db.select({ roundsPlayed: matches.roundsPlayed }).from(matches).where(eq(matches.matchId, matchId)).get()
  if (!match) return
  const roster = db.select({ puuid: matchPlayers.puuid, teamId: matchPlayers.teamId }).from(matchPlayers).where(eq(matchPlayers.matchId, matchId)).all()
  const matchKills = db.select({
    roundNo: kills.roundNo, timeMs: kills.timeMs, killerPuuid: kills.killerPuuid, victimPuuid: kills.victimPuuid, assistantPuuids: kills.assistantPuuids,
  }).from(kills).where(eq(kills.matchId, matchId)).orderBy(asc(kills.timeMs), asc(kills.id)).all()
  const matchRounds = db.select({
    ceremony: rounds.ceremony, ceremonyPuuid: rounds.ceremonyPuuid, firstBloodPuuid: rounds.firstBloodPuuid, winningTeam: rounds.winningTeam, winningTeamRole: rounds.winningTeamRole,
  })
    .from(rounds).where(eq(rounds.matchId, matchId)).all()
  const factsByPuuid = computeMatchPlayerFacts(roster, match.roundsPlayed, matchKills, matchRounds)
  db.transaction((tx) => {
    for (const [puuid, facts] of factsByPuuid) tx.update(matchPlayers).set(facts).where(and(eq(matchPlayers.matchId, matchId), eq(matchPlayers.puuid, puuid))).run()
  })
}

/** Fills the facts of Matches stored before the columns existed (worker start); until then stats derive them at query time. Returns the Matches filled. */
export function backfillMatchPlayerFacts(db: Database): number {
  const matchIds = db.selectDistinct({ matchId: matchPlayers.matchId }).from(matchPlayers).where(isNull(matchPlayers.kastRounds)).all()
  for (const { matchId } of matchIds) fillMatchPlayerFacts(db, matchId)
  return matchIds.length
}
