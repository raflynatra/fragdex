import { and, eq, inArray } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { playerMatchFilter } from "./match-filter"
import { matches, matchPlayers, matchTeams } from "./schema"
import { resultOf, type MatchResult } from "@/lib/directory"

type Db = ReturnType<typeof openDatabase>["db"]

export const PAIR_LATEST_LIMIT = 5

/** A Match a pair shared, with the result from the first player's (`a`) Team. */
export interface PairMatch { matchId: string; mapId: string | null; startedAt: number; result: MatchResult }

export interface PairStats {
  a: string
  b: string
  /** Played Together: same non-null `party_id` in the same Match (a Party is always one Team). Draws count in `matches` only. */
  together: { matches: number; wins: number; losses: number; latest: PairMatch[] }
  /** Head-to-Head: opposing Teams in the same Match; wins/losses from `a`'s side. */
  headToHead: { matches: number; wins: number; losses: number; latest: PairMatch[] }
}

/** One row per pair of `puuids` (n players give n(n-1)/2 pairs, in selection order), sorted by Matches together desc. Counted Matches of the Mode and Act only. */
export function getPairStats(db: Db, puuids: string[], queueId: string, seasonId: string | "all" | null): PairStats[] {
  const rows = puuids.length < 2 ? [] : db
    .select({ matchId: matches.matchId, mapId: matches.mapId, startedAt: matches.startedAt, puuid: matchPlayers.puuid, teamId: matchPlayers.teamId, partyId: matchPlayers.partyId, won: matchTeams.won, roundsWon: matchTeams.roundsWon, roundsLost: matchTeams.roundsLost })
    .from(matchPlayers)
    .innerJoin(matches, eq(matches.matchId, matchPlayers.matchId))
    .innerJoin(matchTeams, and(eq(matchTeams.matchId, matchPlayers.matchId), eq(matchTeams.teamId, matchPlayers.teamId)))
    .where(and(inArray(matchPlayers.puuid, puuids), playerMatchFilter(queueId, seasonId)))
    .all()
  const rowsByMatch = Map.groupBy(rows, (row) => row.matchId)
  const pairs: PairStats[] = puuids.flatMap((a, index) => puuids.slice(index + 1).map((b) => ({
    a, b,
    together: { matches: 0, wins: 0, losses: 0, latest: [] as PairMatch[] },
    headToHead: { matches: 0, wins: 0, losses: 0, latest: [] as PairMatch[] },
  })))
  for (const matchRows of rowsByMatch.values()) {
    for (const pair of pairs) {
      const rowA = matchRows.find((row) => row.puuid === pair.a)
      const rowB = matchRows.find((row) => row.puuid === pair.b)
      if (!rowA || !rowB) continue
      const isTogether = rowA.partyId !== null && rowA.partyId === rowB.partyId
      if (!isTogether && rowA.teamId === rowB.teamId) continue
      const section = isTogether ? pair.together : pair.headToHead
      const result = resultOf(rowA.won, rowA.roundsWon, rowA.roundsLost)
      section.matches++
      if (result === "W") section.wins++
      if (result === "L") section.losses++
      section.latest.push({ matchId: rowA.matchId, mapId: rowA.mapId, startedAt: rowA.startedAt, result })
    }
  }
  for (const pair of pairs) {
    for (const section of [pair.together, pair.headToHead]) {
      section.latest = section.latest.sort((first, second) => second.startedAt - first.startedAt || second.matchId.localeCompare(first.matchId)).slice(0, PAIR_LATEST_LIMIT)
    }
  }
  return pairs.sort((first, second) => second.together.matches - first.together.matches)
}
