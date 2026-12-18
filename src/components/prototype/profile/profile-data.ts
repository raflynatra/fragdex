import { connection } from "next/server"
import { getActLabel, getContent, getContentName, getMainAgentIds } from "@/content/cache"
import { openDatabase } from "@/db/connection"
import { getDirectory } from "@/db/directory"
import { getActSeasonIds } from "@/db/match-filter"
import { getPlayedModes } from "@/db/modes"
import { getActProgressMatches } from "@/db/act-progress"
import { getProfileHeroData } from "@/db/profile"
import { getProfileAgents } from "@/db/profile-agents"
import { getProfileMaps } from "@/db/profile-maps"
import { getProfileMatches } from "@/db/profile-matches"
import { getProfileTeammates } from "@/db/profile-teammates"
import { getProfileOverviewStats, getRoundImpactStats } from "@/db/profile-stats"
import { getProfileStandings } from "@/db/squad-standing"
import { getSquadTrackedPuuids } from "@/db/squads"
import { squads } from "@/db/schema"
import { asc } from "drizzle-orm"
import { deriveActProgress, tierIdOfElo } from "@/lib/act-progress"
import { resolveAct, resolveMode } from "@/lib/act-filter"
import { currentTimeMs } from "@/lib/directory"
import type { MatchRowView } from "@/app/s/[squadSlug]/p/[riotId]/matches-list"

/** Everything the production Overview page loads, for one Tracked Player; same queries, no auth. `?p=name-tag` picks the player (default: the most Matches in the filter). */
export async function loadProfileProto(query: Record<string, string | string[] | undefined>, squadSlug: string) {
  await connection()
  const { sqlite, db } = openDatabase()
  try {
    const firstSquad = db.select().from(squads).orderBy(asc(squads.id)).get()
    if (!firstSquad) throw new Error("prototype needs a Squad in the local DB (FRAGDEX_DB_PATH)")
    const trackedPuuids = getSquadTrackedPuuids(db, firstSquad.id)
    const rawMode = typeof query.mode === "string" ? query.mode : undefined
    const rawAct = typeof query.act === "string" ? query.act : undefined
    const queueId = resolveMode(rawMode, getPlayedModes(db).map((mode) => mode.value))
    const actSeasonIds = getActSeasonIds(db, queueId)
    const seasonId = resolveAct(rawAct, actSeasonIds)
    const directory = getDirectory(db, trackedPuuids, currentTimeMs(), queueId, seasonId, actSeasonIds[0] ?? null)
    const requested = typeof query.p === "string" ? query.p.toLowerCase() : null
    const entry = directory.find((candidate) => candidate.riotId.replace("#", "-").toLowerCase() === requested)
      ?? [...directory].sort((first, second) => second.matchCount - first.matchCount)[0]
    if (!entry) throw new Error("no Tracked Player in the local DB")
    const puuid = entry.puuid

    const heroData = getProfileHeroData(db, trackedPuuids, puuid, queueId, seasonId)
    const overviewStats = entry.matchCount > 0 ? getProfileOverviewStats(db, puuid, queueId, seasonId) : null
    const standings = overviewStats ? getProfileStandings(db, trackedPuuids, currentTimeMs(), puuid, queueId, seasonId) : null
    const roundImpact = overviewStats ? getRoundImpactStats(db, puuid, queueId, seasonId) : null
    const actProgress = entry.matchCount > 0 ? deriveActProgress(getActProgressMatches(db, puuid, queueId, seasonId)) : []
    const maps = getProfileMaps(db, puuid, queueId, seasonId)
    const agents = getProfileAgents(db, puuid, queueId, seasonId)
    const matchRows: MatchRowView[] = getProfileMatches(db, trackedPuuids, puuid, queueId, seasonId, 5).map((match) => {
      const matchMap = match.mapId ? getContent(db, "map", match.mapId) : null
      const agent = match.agentId ? getContent(db, "agent", match.agentId) : null
      const partyIcons = match.partyTeammates.map((teammate) => {
        const teammateAgent = teammate.agentId ? getContent(db, "agent", teammate.agentId) : null
        return { puuid: teammate.puuid, name: teammateAgent?.name ?? "Teammate", iconUrl: teammateAgent?.iconUrl ?? null }
      })
      return { ...match, partyIcons, mapName: matchMap?.name ?? match.mapId ?? "Unknown map", mapImageUrl: matchMap?.imageUrl ?? null, agentName: agent?.name ?? "Unknown agent", agentIconUrl: agent?.iconUrl ?? null }
    })
    const { teammates } = getProfileTeammates(db, trackedPuuids, puuid, queueId, seasonId)
    const actLabel = seasonId !== "all" && seasonId !== null ? getActLabel(db, seasonId) : null

    const mainAgentIds = getMainAgentIds(db, seasonId, queueId)
    const mainAgentId = mainAgentIds.get(puuid)
    const agentRow = mainAgentId ? getContent(db, "agent", mainAgentId) : null
    const tierRow = entry.rank ? getContent(db, "tier", String(entry.rank.tierId)) : null
    const mapRow = heroData.lastMatch?.mapId ? getContent(db, "map", heroData.lastMatch.mapId) : null
    const tierNames: Record<number, string> = {}
    if (actProgress.length > 1) {
      const elos = actProgress.map((point) => point.elo)
      for (let tierId = tierIdOfElo(Math.min(...elos) - 20); tierId <= tierIdOfElo(Math.max(...elos) + 20) + 1; tierId++) {
        const tierName = getContentName(db, "tier", String(tierId))
        if (tierName) tierNames[tierId] = tierName
      }
    }
    const teammateIconUrls: Record<string, string | null> = {}
    for (const teammate of teammates) {
      const teammateAgentId = mainAgentIds.get(teammate.puuid)
      teammateIconUrls[teammate.puuid] = teammateAgentId ? (getContent(db, "agent", teammateAgentId)?.iconUrl ?? null) : null
    }
    return {
      squadSlug,
      riotId: entry.riotId,
      segment: entry.riotId.replace("#", "-"),
      matchCount: entry.matchCount,
      isAllTime: seasonId === "all",
      actLabel,
      lastTen: entry.lastTen,
      players: directory.map((candidate) => ({ riotId: candidate.riotId, segment: candidate.riotId.replace("#", "-"), matchCount: candidate.matchCount })),
      mapSplashUrl: mapRow?.imageUrl ?? null,
      agent: agentRow ? { name: agentRow.name ?? "?", iconUrl: agentRow.iconUrl, portraitUrl: agentRow.imageUrl } : null,
      rank: entry.rank && tierRow ? {
        name: getContentName(db, "tier", String(entry.rank.tierId)) ?? "Ranked",
        iconUrl: tierRow.imageUrl ?? null,
        colour: (tierRow.extra as { color?: string | null } | null)?.color ?? null,
        rr: entry.rank.rr,
        isPeak: entry.rank.isPeak,
      } : null,
      peakRankName: heroData.peakTierId ? getContentName(db, "tier", String(heroData.peakTierId)) : null,
      tabCounts: { ...heroData.tabCounts, teammates: teammates.length },
      overviewStats, standings, roundImpact, actProgress, tierNames, maps, agents, matchRows, teammates, teammateIconUrls,
    }
  } finally {
    sqlite.close()
  }
}

export type ProfileProto = Awaited<ReturnType<typeof loadProfileProto>>
