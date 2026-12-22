import type { openDatabase } from "./connection"
import { getTrackedPlayerCards, type TrackedPlayerCard } from "./stats"
import { getProfileOverviewStatsFor, type ProfileOverviewStats } from "./profile-stats"
import { isUnderRankThreshold } from "@/lib/directory"
import { squadStanding, type SquadStanding } from "@/lib/squad-standing"

type Db = ReturnType<typeof openDatabase>["db"]

export type ProfileStandings = Record<keyof ProfileOverviewStats, SquadStanding | null>

const STAT_KEYS: (keyof ProfileOverviewStats)[] = ["acs", "performanceScore", "kd", "adr", "hsPercent", "kast"]

/**
 * Squad Standing of `puuid` for each Overview stat among Tracked Players with 10+ Matches in the Mode and Act.
 * Null (the card is greyed, "n/10 to rank") when `puuid` is under 10 Matches; under-10 players never compete.
 * `cards` are those players' cards for the same Mode and Act; the Profile page passes its Directory entries to skip a second read.
 */
export function getProfileStandings(db: Db, trackedPuuids: string[], nowMs: number, puuid: string, queueId: string, seasonId: string | "all" | null, cards: TrackedPlayerCard[] = getTrackedPlayerCards(db, trackedPuuids, queueId, seasonId)): ProfileStandings | null {
  const ranked = cards.filter((entry) => !isUnderRankThreshold(entry.matchCount))
  if (!ranked.some((entry) => entry.puuid === puuid)) return null
  const overviews = getProfileOverviewStatsFor(db, ranked.map((entry) => entry.puuid), queueId, seasonId)
  const statsByPuuid = ranked.map((entry) => ({ puuid: entry.puuid, stats: overviews.get(entry.puuid)! }))
  return Object.fromEntries(STAT_KEYS.map((key) => [key, squadStanding(puuid, statsByPuuid.map((row) => ({ puuid: row.puuid, value: row.stats[key].value })))])) as ProfileStandings
}
