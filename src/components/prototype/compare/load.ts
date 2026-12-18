import { connection } from "next/server"
import { getContent, getContentName, getMainAgentIds } from "@/content/cache"
import { openDatabase } from "@/db/connection"
import { getCompareAgentsMaps, type CompareAgentsMaps } from "@/db/compare-agents-maps"
import { getPairStats } from "@/db/compare-pairs"
import { getFirstDeaths } from "@/db/compare-stats"
import { getDirectory } from "@/db/directory"
import { getActSeasonIds } from "@/db/match-filter"
import { getPlayedModes } from "@/db/modes"
import { lookupProfile } from "@/db/profile"
import { getProfileOverviewStats, getRoundImpactStats } from "@/db/profile-stats"
import { getSquadTrackedPuuids } from "@/db/squads"
import { squads } from "@/db/schema"
import { asc } from "drizzle-orm"
import { resolveAct, resolveMode } from "@/lib/act-filter"
import { limitPlayers, parsePlayersParam, type DuelValues } from "@/lib/compare"

export type PrototypePlayer = {
  puuid: string
  riotId: string
  agent: { name: string; iconUrl: string | null } | null
  rank: { name: string; iconUrl: string | null } | null
  values: DuelValues
  topAgents: CompareAgentsMaps["topAgents"]
  maps: CompareAgentsMaps["maps"]
}
export type PrototypePair = { key: string; aRiotId: string; bRiotId: string; togetherMatches: number; togetherWins: number; togetherLosses: number; h2hMatches: number; h2hWins: number; h2hLosses: number }
export type CompareData = { players: PrototypePlayer[]; pairs: PrototypePair[]; options: { riotId: string; matchCount: number }[]; queueId: string; seasonId: string | null }

/** Real local DB data for the first Squad. Players come from `?players=name-tag,...`; with none, the 3 most-played Tracked Players. */
export async function loadCompareData(query: Record<string, string | string[] | undefined>): Promise<CompareData> {
  await connection()
  const { sqlite, db } = openDatabase()
  try {
    const squad = db.select().from(squads).orderBy(asc(squads.id)).get()
    if (!squad) throw new Error("prototype needs a Squad in the local DB")
    const trackedPuuids = getSquadTrackedPuuids(db, squad.id)
    const queueId = resolveMode(query.mode, getPlayedModes(db).map((mode) => mode.value))
    const actSeasonIds = getActSeasonIds(db, queueId)
    const seasonId = resolveAct(query.act ?? "all", actSeasonIds)
    const directory = getDirectory(db, trackedPuuids, Date.now(), queueId, seasonId, actSeasonIds[0] ?? null)
    const requested: string[] = []
    for (const segment of parsePlayersParam(query.players)) {
      const lookup = lookupProfile(db, trackedPuuids, segment)
      if (lookup.kind === "found") requested.push(lookup.puuid)
    }
    // ponytail: default = the 3 most-played plus the least-played player with 10+ Matches, so a thin sample shows up; owners pick with ?players=
    const byMatches = [...directory].sort((first, second) => second.matchCount - first.matchCount)
    const thinnest = byMatches.filter((entry) => entry.matchCount >= 10).at(-1)
    const chosen = limitPlayers(requested.length ? requested : [...byMatches.slice(0, 3), ...(thinnest ? [thinnest] : [])].map((entry) => entry.puuid))
    const mainAgentIds = getMainAgentIds(db, seasonId, queueId)
    const agentsMaps = getCompareAgentsMaps(db, chosen, queueId, seasonId)
    const players = chosen.map((puuid, index): PrototypePlayer => {
      const entry = directory.find((candidate) => candidate.puuid === puuid)!
      const hasMatches = entry.matchCount > 0
      const overview = hasMatches ? getProfileOverviewStats(db, puuid, queueId, seasonId) : null
      const impact = hasMatches ? getRoundImpactStats(db, puuid, queueId, seasonId) : null
      const agentId = mainAgentIds.get(puuid)
      const agentRow = agentId ? getContent(db, "agent", agentId) : null
      const tierRow = entry.rank ? getContent(db, "tier", String(entry.rank.tierId)) : null
      return {
        puuid,
        riotId: entry.riotId,
        agent: agentRow ? { name: agentRow.name ?? "?", iconUrl: agentRow.iconUrl } : null,
        rank: entry.rank ? { name: getContentName(db, "tier", String(entry.rank.tierId)) ?? "Ranked", iconUrl: tierRow?.imageUrl ?? null } : null,
        values: {
          matches: hasMatches ? entry.matchCount : null,
          winPercent: entry.winPercent,
          acs: overview?.acs.value ?? null,
          performanceScore: overview?.performanceScore.value ?? null,
          kd: overview?.kd.value ?? null,
          adr: overview?.adr.value ?? null,
          hsPercent: overview?.hsPercent.value ?? null,
          kast: overview?.kast.value ?? null,
          firstBloods: impact?.firstBloods ?? null,
          firstDeaths: hasMatches ? getFirstDeaths(db, puuid, queueId, seasonId) : null,
          clutchesWon: impact?.clutchesWon ?? null,
        },
        topAgents: agentsMaps[index].topAgents,
        maps: agentsMaps[index].maps,
      }
    })
    const riotIdOf = (puuid: string) => directory.find((entry) => entry.puuid === puuid)!.riotId
    const pairs = chosen.length < 2 ? [] : getPairStats(db, chosen, queueId, seasonId).map((pair): PrototypePair => ({
      key: `${pair.a}:${pair.b}`,
      aRiotId: riotIdOf(pair.a),
      bRiotId: riotIdOf(pair.b),
      togetherMatches: pair.together.matches, togetherWins: pair.together.wins, togetherLosses: pair.together.losses,
      h2hMatches: pair.headToHead.matches, h2hWins: pair.headToHead.wins, h2hLosses: pair.headToHead.losses,
    }))
    return { players, pairs, options: directory.map((entry) => ({ riotId: entry.riotId, matchCount: entry.matchCount })), queueId, seasonId }
  } finally {
    sqlite.close()
  }
}
