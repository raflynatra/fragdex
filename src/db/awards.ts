import { and, eq, inArray, isNotNull, sql } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { getMainAgentIds } from "@/content/cache"
import { getWinPercents } from "./directory"
import { playerMatchFilter } from "./match-filter"
import { getProfileOverviewStatsFor, getRoundImpactStatsFor } from "./profile-stats"
import { matches, matchPlayers, mmrHistory } from "./schema"
import { getTrackedPlayerCards, type TrackedPlayerCard } from "./stats"
import { isUnderRankThreshold } from "@/lib/directory"

type Db = ReturnType<typeof openDatabase>["db"]

export type AwardKey = "topFragger" | "sharpshooter" | "damageDealer" | "opener" | "clutchMaster" | "teamPlayer" | "winner" | "climber" | "grinder"

/** `agentId` is the player's main agent in the filter (null when none); resolve art with getContent(db, "agent", agentId). */
export interface AwardPlayer { puuid: string; riotId: string; agentId: string | null }

export interface Award {
  key: AwardKey
  /** Every player sharing the top value (Q1: ties share the Award); empty when nobody qualifies. */
  holders: AwardPlayer[]
  value: number | null
  /** Players at the next distinct value below the holders; empty when there is none. */
  chasing: AwardPlayer[]
  chasingValue: number | null
  /** Players at the third distinct value (3rd placement for Squad MVP points); empty when there is none. */
  third: AwardPlayer[]
}

export interface Awards {
  awards: Award[]
  /** Players with enough Matches to compete. */
  rankedCount: number
  /** Players under 10 Matches in the filter: greyed, not competing. */
  unranked: { puuid: string; riotId: string; matchCount: number }[]
}

/** Fewer ranked players than this and the Awards table is an empty box. */
export const MIN_RANKED_PLAYERS = 3

type CardWithWinPercent = TrackedPlayerCard & { winPercent: number | null }

function getCardsWithWinPercents(db: Db, trackedPuuids: string[], queueId: string, seasonId: string | "all" | null): CardWithWinPercent[] {
  const cards = getTrackedPlayerCards(db, trackedPuuids, queueId, seasonId)
  const winPercents = getWinPercents(db, cards.map((card) => card.puuid), queueId, seasonId)
  return cards.map((card) => ({ ...card, winPercent: winPercents.get(card.puuid) ?? null }))
}

/** Top value and its holders (all ties), plus the next distinct value below. Null values do not compete. */
export function rankAward(key: AwardKey, candidates: (AwardPlayer & { value: number | null })[]): Award {
  const competing = candidates.filter((candidate): candidate is AwardPlayer & { value: number } => candidate.value !== null)
  const distinctValues = [...new Set(competing.map((candidate) => candidate.value))].sort((first, second) => second - first)
  const playersAt = (value: number | undefined) => competing.filter((candidate) => candidate.value === value).map(({ puuid, riotId, agentId }) => ({ puuid, riotId, agentId }))
  return {
    key,
    holders: playersAt(distinctValues[0]),
    value: distinctValues[0] ?? null,
    chasing: playersAt(distinctValues[1]),
    chasingValue: distinctValues[1] ?? null,
    third: playersAt(distinctValues[2]),
  }
}

/**
 * The nine Awards of active Tracked Players for `queueId` in `seasonId` (Excluded Matches never count).
 * Only players with 10+ counted Matches compete. Count Awards (Opener, Clutch Master, Climber) need a value above 0.
 * Climber sums tracked RR only (Matches with an `mmr_history` rrChange): "since tracking began" (C-7).
 * Home passes its Directory entries and main agents (same Mode and Act) so they are not read twice.
 */
export function getAwards(
  db: Db, trackedPuuids: string[], nowMs: number, queueId: string, seasonId: string | "all" | null,
  entries: CardWithWinPercent[] = getCardsWithWinPercents(db, trackedPuuids, queueId, seasonId),
  sharedMainAgentIds?: Map<string, string>,
): Awards {
  const ranked = entries.filter((entry) => !isUnderRankThreshold(entry.matchCount))
  const unranked = entries.filter((entry) => isUnderRankThreshold(entry.matchCount)).map(({ puuid, riotId, matchCount }) => ({ puuid, riotId, matchCount }))
  if (ranked.length < MIN_RANKED_PLAYERS) return { awards: [], rankedCount: ranked.length, unranked }

  const trackedRr = new Map(db
    .select({ puuid: matchPlayers.puuid, rr: sql<number>`sum(${mmrHistory.rrChange})` })
    .from(matchPlayers)
    .innerJoin(matches, eq(matches.matchId, matchPlayers.matchId))
    .innerJoin(mmrHistory, and(eq(mmrHistory.matchId, matchPlayers.matchId), eq(mmrHistory.puuid, matchPlayers.puuid), isNotNull(mmrHistory.rrChange)))
    .where(and(inArray(matchPlayers.puuid, trackedPuuids), playerMatchFilter(queueId, seasonId)))
    .groupBy(matchPlayers.puuid)
    .all()
    .map((row) => [row.puuid, row.rr]))

  const mainAgentIds = sharedMainAgentIds ?? getMainAgentIds(db, seasonId, queueId, entries.map((entry) => entry.puuid))
  const rankedPuuids = ranked.map((entry) => entry.puuid)
  const overviews = getProfileOverviewStatsFor(db, rankedPuuids, queueId, seasonId)
  const impacts = getRoundImpactStatsFor(db, rankedPuuids, queueId, seasonId)
  const rows = ranked.map((entry) => ({ entry, overview: overviews.get(entry.puuid)!, impact: impacts.get(entry.puuid)! }))
  const positive = (value: number | null) => (value !== null && value > 0 ? value : null)
  const rank = (key: AwardKey, valueOf: (row: (typeof rows)[number]) => number | null) =>
    rankAward(key, rows.map((row) => ({ puuid: row.entry.puuid, riotId: row.entry.riotId, agentId: mainAgentIds.get(row.entry.puuid) ?? null, value: valueOf(row) })))

  return {
    awards: [
      rank("topFragger", (row) => row.overview.acs.value),
      rank("sharpshooter", (row) => row.overview.hsPercent.value),
      rank("damageDealer", (row) => row.overview.adr.value),
      rank("opener", (row) => positive(row.impact.firstBloods / row.entry.matchCount)),
      rank("clutchMaster", (row) => positive(row.impact.clutchesWon)),
      rank("teamPlayer", (row) => row.overview.kast.value),
      rank("winner", (row) => row.entry.winPercent),
      rank("climber", (row) => positive(trackedRr.get(row.entry.puuid) ?? null)),
      rank("grinder", (row) => row.entry.matchCount),
    ],
    rankedCount: ranked.length,
    unranked,
  }
}

