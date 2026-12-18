import { connection } from "next/server"
import { asc, desc } from "drizzle-orm"
import { getContent, getContentName } from "@/content/cache"
import { openDatabase } from "@/db/connection"
import { getMatchDetail, type MatchDetail } from "@/db/match-detail"
import { getMatchEconomy, type MatchEconomy } from "@/db/match-economy"
import { getMatchRounds, parseRoundParam, type MatchRounds } from "@/db/match-rounds"
import { matches, squads } from "@/db/schema"
import { getSquadTrackedPuuids } from "@/db/squads"

export interface RankInfo { name: string | null; iconUrl: string | null }
export interface AgentInfo { name: string; iconUrl: string | null; portraitUrl: string | null }
export interface MatchProto {
  match: MatchDetail
  mapName: string
  mapImageUrl: string | null
  tiers: Map<number, RankInfo>
  agents: Map<string, AgentInfo>
  economy: MatchEconomy
  rounds: MatchRounds
}

/** Real local DB data. `?m=<matchId>` picks the Match; default is the latest non-excluded Match with Tracked Players. `?round=N` picks the Round. */
export async function loadMatch(query: { m?: string | string[]; round?: string | string[] }): Promise<MatchProto> {
  await connection()
  const { sqlite, db } = openDatabase()
  try {
    const squad = db.select().from(squads).orderBy(asc(squads.id)).get()
    if (!squad) throw new Error("prototype needs a Squad in the local DB (FRAGDEX_DB_PATH)")
    const trackedPuuids = getSquadTrackedPuuids(db, squad.id)
    const requestedId = typeof query.m === "string" ? query.m : null
    let match = requestedId ? getMatchDetail(db, trackedPuuids, requestedId) : null
    if (!match) {
      for (const row of db.select({ matchId: matches.matchId }).from(matches).orderBy(desc(matches.startedAt)).limit(60).all()) {
        const candidate = getMatchDetail(db, trackedPuuids, row.matchId)
        if (candidate && !candidate.isExcluded && candidate.squad.length > 0) { match = candidate; break }
      }
    }
    if (!match) throw new Error("no Match with Tracked Players in the local DB")
    const mapRow = match.mapId ? getContent(db, "map", match.mapId) : null
    const tiers = new Map<number, RankInfo>()
    const agents = new Map<string, AgentInfo>()
    const addTier = (tierId: number | null) => {
      if (!tierId || tiers.has(tierId)) return
      tiers.set(tierId, { name: getContentName(db, "tier", String(tierId)), iconUrl: getContent(db, "tier", String(tierId))?.imageUrl ?? null })
    }
    for (const team of match.teams) {
      addTier(team.averageTierId)
      for (const player of team.players) {
        addTier(player.tierId)
        if (!player.agentId || agents.has(player.agentId)) continue
        const agentRow = getContent(db, "agent", player.agentId)
        agents.set(player.agentId, { name: agentRow?.name ?? "Unknown agent", iconUrl: agentRow?.iconUrl ?? null, portraitUrl: agentRow?.imageUrl ?? null })
      }
    }
    return {
      match,
      mapName: mapRow?.name ?? match.mapId ?? "Unknown map",
      mapImageUrl: mapRow?.imageUrl ?? null,
      tiers,
      agents,
      economy: getMatchEconomy(db, match),
      rounds: getMatchRounds(db, match, parseRoundParam(query.round, match.roundsPlayed)),
    }
  } finally {
    sqlite.close()
  }
}
