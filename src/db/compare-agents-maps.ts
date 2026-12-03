import type { openDatabase } from "./connection"
import { getProfileAgents, type ProfileAgent } from "./profile-agents"
import { getProfileMaps, type ProfileMap } from "./profile-maps"

type Db = ReturnType<typeof openDatabase>["db"]

export const COMPARE_TOP_AGENTS = 3

export interface CompareAgentsMaps {
  puuid: string
  /** The Profile Agents tab's first 3 entries (most played). */
  topAgents: ProfileAgent[]
  /** The Profile Maps tab's entries (most played first). */
  maps: ProfileMap[]
}

/** Per player, in `puuids` order: reuses the Profile Agents and Maps queries so values equal those tabs. */
export function getCompareAgentsMaps(db: Db, puuids: string[], queueId: string, seasonId: string | "all" | null): CompareAgentsMaps[] {
  return puuids.map((puuid) => ({
    puuid,
    topAgents: getProfileAgents(db, puuid, queueId, seasonId).slice(0, COMPARE_TOP_AGENTS),
    maps: getProfileMaps(db, puuid, queueId, seasonId),
  }))
}
