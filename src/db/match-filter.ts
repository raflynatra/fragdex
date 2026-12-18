import { and, desc, eq, isNotNull, sql } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { matches } from "./schema"

/** Matches that count toward stats of `queueId`: Excluded Matches (custom games, Remakes) never do. */
export function countedMatches(queueId: string) {
  return and(eq(matches.queueId, queueId), eq(matches.isCustom, false), eq(matches.isRemake, false))
}

/** Matches counted for `queueId` in `seasonId`, or in every Act when `seasonId` is "all". */
export function matchFilter(queueId: string, seasonId: string | "all" | null) {
  return seasonId === "all" ? countedMatches(queueId) : and(countedMatches(queueId), eq(matches.seasonId, seasonId ?? ""))
}

/** Season ids with at least one counted Match, newest first (the first is the default Act). */
export function getActSeasonIds(db: ReturnType<typeof openDatabase>["db"], queueId: string = "competitive"): string[] {
  return db
    .select({ seasonId: matches.seasonId })
    .from(matches)
    .where(and(countedMatches(queueId), isNotNull(matches.seasonId)))
    .groupBy(matches.seasonId)
    .orderBy(desc(sql`max(${matches.startedAt})`))
    .all()
    .map((row) => row.seasonId!)
}

/**
 * Same rows as matchFilter, for queries already narrowed to a few puuids. For every Act the unary `+` keeps SQLite from driving the join from
 * the `matches` index (it has no statistics and probes `match_players` once per Match), so it walks the player's own rows instead.
 * One Act keeps the index: its (queue, season) prefix is selective.
 */
export function playerMatchFilter(queueId: string, seasonId: string | "all" | null) {
  if (seasonId !== "all") return matchFilter(queueId, seasonId)
  return and(sql`+${matches.queueId} = ${queueId}`, eq(matches.isCustom, false), eq(matches.isRemake, false))
}
