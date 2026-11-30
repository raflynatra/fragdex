import { eq } from "drizzle-orm"
import { matchSchema } from "@/lib/henrikdev/schemas"
import { matchPlayers, matches, matchTeams } from "@/db/schema"
import { readRawMatch, type Database } from "./raw-store"

/**
 * Projects the raw Match into derived rows (ADR-4, DM section 3). Idempotent: existing
 * derived rows for the Match are deleted (children cascade) and inserted again.
 * Matches without exactly 2 Teams stay raw only. Returns whether rows were derived.
 */
export function normalizeMatch(db: Database, matchId: string): { derived: boolean } {
  const match = matchSchema.parse(readRawMatch(db, matchId))
  const { metadata } = match

  return db.transaction((tx) => {
    tx.delete(matches).where(eq(matches.matchId, matchId)).run()
    if (match.teams.length !== 2) return { derived: false }

    // Surrender pads rounds[] with fake "Surrendered" rounds; they are not played.
    const roundsPlayed = match.rounds.filter((round) => round.result !== "Surrendered").length
    tx.insert(matches).values({
      matchId,
      queueId: metadata.queue.id,
      modeType: metadata.queue.mode_type,
      seasonId: metadata.season.id,
      mapId: metadata.map.id,
      gameVersion: metadata.game_version,
      startedAt: Date.parse(metadata.started_at),
      lengthMs: metadata.game_length_in_ms,
      roundsPlayed,
      endedBySurrender: roundsPlayed < match.rounds.length,
      mvpPuuid: metadata.mvp?.puuid ?? null,
    }).run()
    tx.insert(matchTeams).values(match.teams.map((team) => ({
      matchId,
      teamId: team.team_id,
      roundsWon: team.rounds.won,
      roundsLost: team.rounds.lost,
      won: team.won,
      mvpPuuid: team.mvp?.puuid ?? null,
    }))).run()
    tx.insert(matchPlayers).values(match.players.map((player) => ({
      matchId,
      puuid: player.puuid,
      riotId: `${player.name}#${player.tag}`,
      teamId: player.team_id,
      partyId: player.party_id,
      agentId: player.agent.id,
      tierId: player.tier.id,
      score: player.stats.score,
      kills: player.stats.kills,
      deaths: player.stats.deaths,
      assists: player.stats.assists,
      headshots: player.stats.headshots,
      bodyshots: player.stats.bodyshots,
      legshots: player.stats.legshots,
      damageDealt: player.stats.damage.dealt,
      damageReceived: player.stats.damage.received,
      afkRounds: player.behavior.afk_rounds,
      performanceScore: player.performance?.score ?? null,
    }))).run()
    return { derived: true }
  })
}
