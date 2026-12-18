import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { playerMatchFilter } from "./match-filter"
import { hasUncomputedFacts } from "./profile-stats"
import { kills, matches, matchPlayers } from "./schema"

type Db = ReturnType<typeof openDatabase>["db"]

/** Rounds where `puuid` was the first to die (victim of the earliest Kill of the Round), over counted Matches of the Mode and Act. */
export function getFirstDeaths(db: Db, puuid: string, queueId: string, seasonId: string | "all" | null): number {
  const stored = db.select({ firstDeaths: sql<number>`coalesce(sum(${matchPlayers.firstDeaths}), 0)` }).from(matchPlayers)
    .innerJoin(matches, eq(matches.matchId, matchPlayers.matchId))
    .where(and(eq(matchPlayers.puuid, puuid), playerMatchFilter(queueId, seasonId))).get()!.firstDeaths
  // Matches stored before the column existed (not backfilled yet) are derived from the kills.
  if (!hasUncomputedFacts(db)) return stored
  const matchIds = db.select({ matchId: matches.matchId }).from(matchPlayers).innerJoin(matches, eq(matches.matchId, matchPlayers.matchId))
    .where(and(eq(matchPlayers.puuid, puuid), isNull(matchPlayers.kastRounds), playerMatchFilter(queueId, seasonId))).all().map((match) => match.matchId)
  if (!matchIds.length) return stored
  const firstKillByRound = new Map<string, { timeMs: number; victimPuuid: string | null }>()
  for (const kill of db.select().from(kills).where(inArray(kills.matchId, matchIds)).orderBy(asc(kills.timeMs), asc(kills.id)).all()) {
    const roundKey = `${kill.matchId}:${kill.roundNo}`
    const earliest = firstKillByRound.get(roundKey)
    if (!earliest || kill.timeMs < earliest.timeMs) firstKillByRound.set(roundKey, { timeMs: kill.timeMs, victimPuuid: kill.victimPuuid })
  }
  return stored + [...firstKillByRound.values()].filter((firstKill) => firstKill.victimPuuid === puuid).length
}
