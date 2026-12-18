import { and, asc, eq } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { playerMatchFilter } from "./match-filter"
import { matches, matchPlayers, mmrHistory } from "./schema"
import type { ProgressMatch } from "@/lib/act-progress"

/** Counted Matches of `puuid` in the Mode and Act, oldest first, with tracked rating where mmr_history has it. */
export function getActProgressMatches(db: ReturnType<typeof openDatabase>["db"], puuid: string, queueId: string, seasonId: string | "all" | null): ProgressMatch[] {
  return db
    .select({ matchId: matches.matchId, elo: mmrHistory.elo, rrChange: mmrHistory.rrChange })
    .from(matchPlayers)
    .innerJoin(matches, eq(matches.matchId, matchPlayers.matchId))
    .leftJoin(mmrHistory, and(eq(mmrHistory.matchId, matchPlayers.matchId), eq(mmrHistory.puuid, matchPlayers.puuid)))
    .where(and(eq(matchPlayers.puuid, puuid), playerMatchFilter(queueId, seasonId)))
    .orderBy(asc(matches.startedAt), asc(matches.matchId))
    .all()
}
