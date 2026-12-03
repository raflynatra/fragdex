import { and, eq, ne } from "drizzle-orm"
import { matchSchema } from "@/lib/henrikdev/schemas"
import { kills, matchPlayers, matches, matchTeams, mmrHistory, roundEconomy, rounds } from "@/db/schema"
import { fillMatchPlayerFacts } from "./match-player-facts"
import { readRawMatch, type Database } from "./raw-store"

/**
 * Remake heuristic (A-4, UNVERIFIED until the first real Remake is seen): ended by surrender,
 * at most 3 real Rounds, and no stored RR change for the Match. A Match with no mmr_history row
 * counts as "no RR change", so the flag is only reliable once RR rows are synced; call
 * refreshRemakeFlag after appending mmr_history. Data limit: only the newest 20 MMR entries are ever
 * fetched, so an older early surrender never gets RR rows and is flagged Remake even if it had an RR change.
 */
export const REMAKE_MAX_ROUNDS = 3

/** Custom games arrive with `metadata.queue.id` "custom" (rule M-6); they are Excluded Matches. */
export const CUSTOM_QUEUE_ID = "custom"

/** Flags Matches stored before is_custom was set (worker start); idempotent. Returns the rows fixed. */
export function backfillCustomFlag(db: Database): number {
  return db.update(matches).set({ isCustom: true }).where(and(eq(matches.queueId, CUSTOM_QUEUE_ID), eq(matches.isCustom, false))).run().changes
}

export function refreshRemakeFlag(db: Database, matchId: string) {
  const match = db.select().from(matches).where(eq(matches.matchId, matchId)).get()
  if (!match) return
  const hasRrChange = db.select({ puuid: mmrHistory.puuid }).from(mmrHistory)
    .where(and(eq(mmrHistory.matchId, matchId), ne(mmrHistory.rrChange, 0))).get() !== undefined
  const isRemake = match.endedBySurrender && match.roundsPlayed <= REMAKE_MAX_ROUNDS && !hasRrChange
  db.update(matches).set({ isRemake }).where(eq(matches.matchId, matchId)).run()
}

/**
 * Projects the raw Match into derived rows (ADR-4, DM section 3). Idempotent: existing
 * derived rows for the Match are deleted (children cascade) and inserted again.
 * Matches without exactly 2 Teams stay raw only. Returns whether rows were derived.
 */
export function normalizeMatch(db: Database, matchId: string): { derived: boolean } {
  const match = matchSchema.parse(readRawMatch(db, matchId))
  const { metadata } = match

  const result = db.transaction((tx) => {
    tx.delete(matches).where(eq(matches.matchId, matchId)).run()
    if (match.teams.length !== 2) return { derived: false }

    // Surrender pads rounds[] with fake "Surrendered" rounds; they are not played.
    const roundsPlayed = match.rounds.filter((round) => round.result !== "Surrendered").length
    tx.insert(matches).values({
      matchId,
      queueId: metadata.queue.id,
      modeType: metadata.queue.mode_type,
      isCustom: metadata.queue.id === CUSTOM_QUEUE_ID,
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

    // Padded Surrendered rounds sit at the end of rounds[], so index + 1 is the 1-based Round number.
    const realRounds = match.rounds.slice(0, roundsPlayed)
    if (realRounds.length) {
      tx.insert(rounds).values(realRounds.map((round, roundIndex) => ({
        matchId,
        roundNo: roundIndex + 1,
        result: round.result,
        winningTeam: round.winning_team,
        winningTeamRole: round.winning_team_role,
        ceremony: round.ceremony,
        ceremonyPuuid: round.ceremony_player?.puuid ?? null,
        firstBloodPuuid: round.first_blood?.puuid ?? null,
        plantSite: round.plant?.site ?? null,
        planterPuuid: round.plant?.player.puuid ?? null,
        plantMs: round.plant?.round_time_in_ms ?? null,
        defuserPuuid: round.defuse?.player.puuid ?? null,
        defuseMs: round.defuse?.round_time_in_ms ?? null,
      }))).run()
    }
    const economyRows = realRounds.flatMap((round, roundIndex) => round.stats.map((playerStats) => ({
      matchId,
      roundNo: roundIndex + 1,
      puuid: playerStats.player.puuid,
      loadoutValue: playerStats.economy.loadout_value,
      remaining: playerStats.economy.remaining,
      weaponId: playerStats.economy.weapon?.id ?? null,
      armorId: playerStats.economy.armor?.id ?? null,
    })))
    if (economyRows.length) tx.insert(roundEconomy).values(economyRows).run()

    const killRows = match.kills.filter((kill) => kill.round < roundsPlayed).map((kill) => {
      const killerLocation = kill.player_locations.find((entry) => entry.player.puuid === kill.killer.puuid)?.location
      return {
        matchId,
        roundNo: kill.round + 1, // kills[].round is 0-based
        timeMs: kill.time_in_round_in_ms,
        killerPuuid: kill.killer.puuid,
        victimPuuid: kill.victim.puuid,
        weaponId: kill.weapon?.id ?? null,
        weaponName: kill.weapon?.name ?? null,
        weaponType: kill.weapon?.type ?? null,
        // Map units are centimetres; null when the killer position is missing.
        distanceCm: killerLocation
          ? Math.round(Math.hypot(killerLocation.x - kill.location.x, killerLocation.y - kill.location.y))
          : null,
        assistantPuuids: kill.assistants.map((assistant) => assistant.puuid),
      }
    })
    if (killRows.length) tx.insert(kills).values(killRows).run()
    return { derived: true }
  })
  if (result.derived) {
    fillMatchPlayerFacts(db, matchId)
    refreshRemakeFlag(db, matchId)
  }
  return result
}
