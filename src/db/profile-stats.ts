import { isNull, sql } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { playerMatchFilter } from "./match-filter"
import { matchPlayers } from "./schema"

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
  // One plain loop: this runs for six stats over every Match of every player, so per-Match allocations add up.
  let numeratorSum = 0, denominatorSum = 0
  const series: number[] = []
  for (const totals of allMatchTotals) {
    const [numerator, denominator] = pick(totals)
    numeratorSum += numerator
    denominatorSum += denominator
    const point = ratio(numerator, denominator, scale)
    if (point !== null) series.push(point)
  }
  return { value: ratio(numeratorSum, denominatorSum, scale), series }
}

/**
 * Tracked Matches of `puuids` that count for the Mode and Act, with Team sizes; the shared base of the round-level fallbacks below.
 * Only rows whose round facts are not stored yet (`kast_rounds` null): computed rows are summed straight from `match_players`.
 */
function ownMatchesCte(puuids: string[], queueId: string, seasonId: string | "all" | null) {
  return sql`own as materialized (
    select match_players.match_id as match_id, match_players.puuid as puuid, match_players.team_id as team_id, matches.rounds_played as rounds_played,
      (select count(*) from match_players roster where roster.match_id = match_players.match_id and roster.team_id = match_players.team_id) as team_size,
      (select count(*) from match_players roster where roster.match_id = match_players.match_id and roster.team_id <> match_players.team_id) as opponent_size
    from match_players join matches on matches.match_id = match_players.match_id
    where match_players.puuid in (${sql.join(puuids.map((puuid) => sql`${puuid}`), sql`, `)}) and match_players.kast_rounds is null and ${playerMatchFilter(queueId, seasonId)})`
}

/** Whether any Match still lacks stored round facts, so the query-time fallbacks below have rows to derive (a constant-time probe via the partial index, the fallbacks are not). */
export function hasUncomputedFacts(db: Db): boolean {
  return db.select({ matchId: matchPlayers.matchId }).from(matchPlayers).where(isNull(matchPlayers.kastRounds)).limit(1).get() !== undefined
}

/**
 * Rounds lost for KAST per Match and player, aggregated in SQL: a round is lost when the player died (first death in rounds 1..roundsPlayed),
 * got no Kill or Assist in it, and was not Traded (a teammate killing the killer within TRADE_WINDOW_MS). Same rules as countKastRounds.
 */
function getKastLostRounds(db: Db, puuids: string[], queueId: string, seasonId: string | "all" | null): Map<string, number> {
  if (!hasUncomputedFacts(db)) return new Map()
  const rows = db.all<{ matchId: string; puuid: string; lostRounds: number }>(sql`
    with ${ownMatchesCte(puuids, queueId, seasonId)},
    deaths as materialized (
      select own.match_id as match_id, own.puuid as puuid, own.team_id as team_id, kills.round_no as round_no, min(kills.time_ms) as time_ms, kills.killer_puuid as killer_puuid
      from own join kills on kills.match_id = own.match_id and kills.victim_puuid = own.puuid and kills.round_no between 1 and own.rounds_played
      group by own.match_id, own.puuid, kills.round_no)
    select deaths.match_id as matchId, deaths.puuid as puuid, count(*) as lostRounds from deaths
    where not exists (
        select 1 from kills involved where involved.match_id = deaths.match_id and involved.round_no = deaths.round_no
          and (involved.killer_puuid = deaths.puuid or instr(involved.assistant_puuids, '"' || deaths.puuid || '"') > 0))
      and not (deaths.killer_puuid is not null and exists (
        select 1 from kills trade join match_players teammate on teammate.match_id = trade.match_id and teammate.puuid = trade.killer_puuid and teammate.team_id = deaths.team_id
        where trade.match_id = deaths.match_id and trade.round_no = deaths.round_no and trade.victim_puuid = deaths.killer_puuid
          and trade.killer_puuid <> deaths.puuid and trade.time_ms >= deaths.time_ms and trade.time_ms <= deaths.time_ms + ${TRADE_WINDOW_MS}))
    group by deaths.match_id, deaths.puuid`)
  return new Map(rows.map((row) => [`${row.matchId}|${row.puuid}`, row.lostRounds]))
}

/** Overview stat cards for every player in `puuids` in one pass (Awards and Squad Standing rank all players). */
export function getProfileOverviewStatsFor(db: Db, puuids: string[], queueId: string, seasonId: string | "all" | null): Map<string, ProfileOverviewStats> {
  if (!puuids.length) return new Map()
  // Raw SQL, not the query builder: 30k rows for ~10 players, and the builder's per-column mapping dominated the time.
  const ownMatches = db.all<{
    matchId: string; puuid: string; rounds: number; score: number; kills: number; deaths: number; damage: number; headshots: number
    bodyshots: number; legshots: number; performanceScore: number | null; storedKastRounds: number | null
  }>(sql`
    select matches.match_id as matchId, match_players.puuid as puuid, matches.rounds_played as rounds, match_players.score as score,
      match_players.kills as kills, match_players.deaths as deaths, match_players.damage_dealt as damage, match_players.headshots as headshots,
      match_players.bodyshots as bodyshots, match_players.legshots as legshots, match_players.performance_score as performanceScore,
      match_players.kast_rounds as storedKastRounds
    from match_players join matches on matches.match_id = match_players.match_id
    where match_players.puuid in (${sql.join(puuids.map((puuid) => sql`${puuid}`), sql`, `)}) and ${playerMatchFilter(queueId, seasonId)}
    order by matches.started_at asc, matches.match_id`)
  const kastLostRounds = getKastLostRounds(db, puuids, queueId, seasonId)
  const ownMatchesByPuuid = Map.groupBy(ownMatches, (match) => match.puuid)
  return new Map(puuids.map((puuid) => {
    const allMatchTotals: MatchTotals[] = (ownMatchesByPuuid.get(puuid) ?? []).map((match) => ({
      rounds: match.rounds, score: match.score, kills: match.kills, deaths: match.deaths, damage: match.damage,
      headshots: match.headshots, shots: match.headshots + match.bodyshots + match.legshots,
      kastRounds: match.storedKastRounds ?? match.rounds - (kastLostRounds.get(`${match.matchId}|${puuid}`) ?? 0),
      performanceScore: match.performanceScore,
    }))
    const performancePoints = allMatchTotals.map((totals) => totals.performanceScore).filter((point) => point !== null)
    return [puuid, {
      acs: buildStat(allMatchTotals, (totals) => [totals.score, totals.rounds]),
      performanceScore: {
        value: performancePoints.length ? performancePoints.reduce((sum, point) => sum + point, 0) / performancePoints.length : null,
        series: performancePoints,
      },
      kd: buildStat(allMatchTotals, (totals) => [totals.kills, totals.deaths]),
      adr: buildStat(allMatchTotals, (totals) => [totals.damage, totals.rounds]),
      hsPercent: buildStat(allMatchTotals, (totals) => [totals.headshots, totals.shots], 100),
      kast: buildStat(allMatchTotals, (totals) => [totals.kastRounds, totals.rounds], 100),
    }]
  }))
}

/** Overview stat cards for one player in `seasonId` (or "all"): totals summed over counted Matches, never mixing Modes; surrendered Matches divide by their real Rounds. */
export function getProfileOverviewStats(db: Db, puuid: string, queueId: string, seasonId: string | "all" | null): ProfileOverviewStats {
  return getProfileOverviewStatsFor(db, [puuid], queueId, seasonId).get(puuid)!
}

export interface RoundImpactStats {
  firstBloods: number
  /** From Riot's CeremonyClutch. */
  clutchesWon: number
  /** From the kill timeline, which can disagree with the ceremony count behind `clutchesWon`; clamped to at least `clutchesWon` since a won clutch was played. */
  clutchesPlayed: number
  /** Rounds with exactly 3, 4 or 5 Kills by the player. */
  multiKills: { threeK: number; fourK: number; fiveK: number }
}

/**
 * Rounds (1..roundsPlayed) where `puuid` was alive with every other teammate dead and at least one opponent alive.
 * Kills sharing a timestamp land together: a player dying the same instant as the last teammate is not clutching.
 * Known gap: a Clove "Not Dead Yet" revive is recorded as a self-kill, after which the replay treats that player as dead, so a clutch after a revive can be missed.
 */
export function countClutchesPlayed(puuid: string, roundsPlayed: number, matchKills: KillEvent[], teamPuuids: ReadonlySet<string>, opponentPuuids: ReadonlySet<string>): number {
  let clutchesPlayed = 0
  for (let roundNo = 1; roundNo <= roundsPlayed; roundNo++) {
    const roundKills = matchKills.filter((kill) => kill.roundNo === roundNo).sort((first, second) => first.timeMs - second.timeMs)
    const deadPuuids = new Set<string>()
    const aliveCount = (puuids: ReadonlySet<string>) => [...puuids].filter((alive) => !deadPuuids.has(alive)).length
    for (let index = 0; index < roundKills.length; index++) {
      const { victimPuuid } = roundKills[index]
      if (victimPuuid) deadPuuids.add(victimPuuid)
      if (roundKills[index + 1]?.timeMs === roundKills[index].timeMs) continue
      if (deadPuuids.has(puuid)) break
      if (aliveCount(teamPuuids) === 1 && aliveCount(opponentPuuids) > 0) { clutchesPlayed++; break }
    }
  }
  return clutchesPlayed
}

/**
 * Clutches played per player in SQL, same rules as countClutchesPlayed. Solved per Team and Round: a Clutch needs every teammate
 * but one dead, the survivor being the player alive at the earliest kill timestamp t at or after the last of those deaths (kills
 * sharing a timestamp land together). The survivor is either the one Team member with no death, or the strictly last to die.
 * An opponent must also be alive at t; both conditions only get harder as t grows, so that earliest t decides.
 * Solo-Team Modes (no teammates) start at the first kill of the Round.
 */
function getClutchesPlayed(db: Db, puuids: string[], queueId: string, seasonId: string | "all" | null): Map<string, number> {
  if (!hasUncomputedFacts(db)) return new Map()
  const rows = db.all<{ puuid: string; clutchesPlayed: number }>(sql`
    with ${ownMatchesCte(puuids, queueId, seasonId)},
    first_deaths as materialized (
      select kills.match_id as match_id, kills.round_no as round_no, kills.victim_puuid as victim_puuid, roster.team_id as team_id, roster.rowid as roster_rowid, min(kills.time_ms) as time_ms
      from (select distinct match_id, rounds_played from own) own_match
        join kills on kills.match_id = own_match.match_id and kills.round_no between 1 and own_match.rounds_played
        join match_players roster on roster.match_id = kills.match_id and roster.puuid = kills.victim_puuid
      group by kills.match_id, kills.round_no, kills.victim_puuid),
    ranked_deaths as materialized (
      select first_deaths.*, row_number() over (partition by match_id, round_no, team_id order by time_ms desc) as rank_from_last from first_deaths),
    team_rounds as materialized (
      select match_id, round_no, team_id, count(*) as dead_count, sum(roster_rowid) as dead_rowids,
        max(case when rank_from_last = 1 then time_ms end) as last_ms, max(case when rank_from_last = 1 then victim_puuid end) as last_victim_puuid,
        max(case when rank_from_last = 2 then time_ms end) as second_last_ms
      from ranked_deaths group by match_id, round_no, team_id),
    teams as materialized (
      select match_id, team_id, count(*) as team_size, sum(rowid) as member_rowids
      from match_players where match_id in (select match_id from own) group by match_id, team_id),
    candidates as materialized (
      select team_rounds.match_id as match_id, team_rounds.round_no as round_no, member.puuid as puuid, team_rounds.last_ms as dead_at_ms
      from team_rounds join teams on teams.match_id = team_rounds.match_id and teams.team_id = team_rounds.team_id
        join match_players member on member.rowid = teams.member_rowids - team_rounds.dead_rowids
      where teams.team_size > 1 and team_rounds.dead_count = teams.team_size - 1
      union all
      select team_rounds.match_id, team_rounds.round_no, team_rounds.last_victim_puuid, team_rounds.second_last_ms
      from team_rounds join teams on teams.match_id = team_rounds.match_id and teams.team_id = team_rounds.team_id
      where teams.team_size > 1 and team_rounds.dead_count = teams.team_size and team_rounds.last_ms > team_rounds.second_last_ms
      union all
      select own.match_id, kills.round_no, own.puuid, -1
      from own join kills on kills.match_id = own.match_id and kills.round_no between 1 and own.rounds_played
      where own.team_size = 1
      group by own.match_id, own.puuid, kills.round_no),
    decided as materialized (
      select own.match_id as match_id, own.puuid as puuid, own.team_id as team_id, own.opponent_size as opponent_size, candidates.round_no as round_no,
        (select min(kills.time_ms) from kills where kills.match_id = candidates.match_id and kills.round_no = candidates.round_no and kills.time_ms >= candidates.dead_at_ms) as decided_at
      from candidates join own on own.match_id = candidates.match_id and own.puuid = candidates.puuid)
    select puuid, count(*) as clutchesPlayed from (
      select decided.puuid as puuid, count(opponent_death.victim_puuid) as opponents_dead, decided.opponent_size as opponent_size
      from decided
        left join first_deaths own_death on own_death.match_id = decided.match_id and own_death.round_no = decided.round_no and own_death.victim_puuid = decided.puuid
        left join first_deaths opponent_death on opponent_death.match_id = decided.match_id and opponent_death.round_no = decided.round_no and opponent_death.team_id <> decided.team_id and opponent_death.time_ms <= decided.decided_at
      where decided.decided_at is not null and (own_death.time_ms is null or own_death.time_ms > decided.decided_at)
      group by decided.match_id, decided.puuid, decided.round_no
      having opponents_dead < opponent_size)
    group by puuid`)
  return new Map(rows.map((row) => [row.puuid, row.clutchesPlayed]))
}

/** Round impact strips for every player in `puuids` in one pass: counts over counted Matches of the Mode and Act (Excluded Matches never count). */
export function getRoundImpactStatsFor(db: Db, puuids: string[], queueId: string, seasonId: string | "all" | null): Map<string, RoundImpactStats> {
  const statsByPuuid = new Map(puuids.map((puuid) => [puuid, { firstBloods: 0, clutchesWon: 0, clutchesPlayed: 0, multiKills: { threeK: 0, fourK: 0, fiveK: 0 } } as RoundImpactStats]))
  if (!puuids.length) return statsByPuuid
  const addImpact = (row: { puuid: string; firstBloods: number; clutchesWon: number; clutchesPlayed: number; threeK: number; fourK: number; fiveK: number }) => {
    const stats = statsByPuuid.get(row.puuid)!
    stats.firstBloods += row.firstBloods
    stats.clutchesWon += row.clutchesWon
    stats.clutchesPlayed += row.clutchesPlayed
    stats.multiKills.threeK += row.threeK
    stats.multiKills.fourK += row.fourK
    stats.multiKills.fiveK += row.fiveK
  }
  // Matches with stored round facts are plain sums.
  for (const row of db.all<Parameters<typeof addImpact>[0]>(sql`
    select match_players.puuid as puuid, sum(first_bloods) as firstBloods, sum(clutches_won) as clutchesWon, sum(clutches_played) as clutchesPlayed,
      sum(three_kills) as threeK, sum(four_kills) as fourK, sum(five_kills) as fiveK
    from match_players join matches on matches.match_id = match_players.match_id
    where match_players.puuid in (${sql.join(puuids.map((puuid) => sql`${puuid}`), sql`, `)}) and match_players.kast_rounds is not null and ${playerMatchFilter(queueId, seasonId)}
    group by match_players.puuid`)) addImpact(row)
  // Matches stored before the columns existed (not backfilled yet) are derived from rounds and kills.
  if (!hasUncomputedFacts(db)) return finishRoundImpact(statsByPuuid)
  for (const row of db.all<{ puuid: string; firstBloods: number; clutchesWon: number }>(sql`
    with ${ownMatchesCte(puuids, queueId, seasonId)}
    select own.puuid as puuid, coalesce(sum(rounds.first_blood_puuid = own.puuid), 0) as firstBloods,
      coalesce(sum(rounds.ceremony = 'CeremonyClutch' and rounds.ceremony_puuid = own.puuid), 0) as clutchesWon
    from own join rounds on rounds.match_id = own.match_id group by own.puuid`)) {
    addImpact({ ...row, clutchesPlayed: 0, threeK: 0, fourK: 0, fiveK: 0 })
  }
  // Self-kills (Fall, Bomb, Clove revive) and team kills do not count toward multi-kills.
  for (const row of db.all<{ puuid: string; threeK: number; fourK: number; fiveK: number }>(sql`
    with ${ownMatchesCte(puuids, queueId, seasonId)}
    select puuid, sum(kill_count = 3) as threeK, sum(kill_count = 4) as fourK, sum(kill_count >= 5) as fiveK from (
      select own.puuid as puuid, count(*) as kill_count
      from own join kills on kills.match_id = own.match_id and kills.killer_puuid = own.puuid
        left join match_players victim on victim.match_id = kills.match_id and victim.puuid = kills.victim_puuid
      where kills.victim_puuid is not null and kills.victim_puuid <> '' and (victim.team_id is null or victim.team_id <> own.team_id)
      group by own.puuid, kills.match_id, kills.round_no having count(*) >= 3)
    group by puuid`)) {
    addImpact({ ...row, firstBloods: 0, clutchesWon: 0, clutchesPlayed: 0 })
  }
  for (const [puuid, clutchesPlayed] of getClutchesPlayed(db, puuids, queueId, seasonId)) statsByPuuid.get(puuid)!.clutchesPlayed += clutchesPlayed
  return finishRoundImpact(statsByPuuid)
}

function finishRoundImpact(statsByPuuid: Map<string, RoundImpactStats>) {
  for (const stats of statsByPuuid.values()) stats.clutchesPlayed = Math.max(stats.clutchesPlayed, stats.clutchesWon)
  return statsByPuuid
}

/** Overview round impact strip for one player. */
export function getRoundImpactStats(db: Db, puuid: string, queueId: string, seasonId: string | "all" | null): RoundImpactStats {
  return getRoundImpactStatsFor(db, [puuid], queueId, seasonId).get(puuid)!
}
