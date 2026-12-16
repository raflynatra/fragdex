import { and, eq, inArray, sql } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { matchFilter } from "./match-filter"
import { matches, matchPlayers, players } from "./schema"

export interface TrackedPlayerCard {
  puuid: string
  riotId: string
  isAdmin: boolean
  /** score / rounds played, summed over Matches; null when no rounds. */
  acs: number | null
  /** kills / deaths; null when no deaths. */
  kd: number | null
  matchCount: number
}

/**
 * One card per Tracked Player in `trackedPuuids` (Admin first) from stored data. Never mixes Modes:
 * only `queueId` Matches in the Act (or all) count; Remakes (ended by surrender, <= 3 real rounds) and custom Matches are excluded.
 */
export function getTrackedPlayerCards(
  db: ReturnType<typeof openDatabase>["db"],
  trackedPuuids: string[],
  queueId: string = "competitive",
  seasonId: string | "all" | null = "all",
): TrackedPlayerCard[] {
  return db
    .select({
      puuid: players.puuid,
      riotId: players.riotId,
      isAdmin: players.isAdmin,
      score: sql<number>`coalesce(sum(case when ${matches.matchId} is not null then ${matchPlayers.score} else 0 end), 0)`,
      rounds: sql<number>`coalesce(sum(${matches.roundsPlayed}), 0)`,
      kills: sql<number>`coalesce(sum(case when ${matches.matchId} is not null then ${matchPlayers.kills} else 0 end), 0)`,
      deaths: sql<number>`coalesce(sum(case when ${matches.matchId} is not null then ${matchPlayers.deaths} else 0 end), 0)`,
      matchCount: sql<number>`count(${matches.matchId})`,
    })
    .from(players)
    .leftJoin(matchPlayers, eq(matchPlayers.puuid, players.puuid))
    .leftJoin(
      matches,
      and(eq(matches.matchId, matchPlayers.matchId), matchFilter(queueId, seasonId)),
    )
    .where(inArray(players.puuid, trackedPuuids))
    .groupBy(players.puuid)
    .orderBy(sql`${players.isAdmin} desc`, players.riotId)
    .all()
    .map((row) => ({
      puuid: row.puuid,
      riotId: row.riotId,
      isAdmin: row.isAdmin,
      acs: row.rounds > 0 ? row.score / row.rounds : null,
      kd: row.deaths > 0 ? row.kills / row.deaths : null,
      matchCount: row.matchCount,
    }))
}
