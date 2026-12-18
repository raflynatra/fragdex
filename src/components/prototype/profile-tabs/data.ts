import { asc } from "drizzle-orm"
import { getContent, getMainAgentIds } from "@/content/cache"
import { openDatabase } from "@/db/connection"
import { getActSeasonIds } from "@/db/match-filter"
import { getPlayedModes } from "@/db/modes"
import { getProfileAgents, type ProfileAgent } from "@/db/profile-agents"
import { getProfileMaps, type ProfileMap } from "@/db/profile-maps"
import { getProfileMatches, type ProfileMatch } from "@/db/profile-matches"
import { getProfileTeammates, type StackRow, type TeammateRow } from "@/db/profile-teammates"
import { getProfileWeapons, type ProfileWeapon } from "@/db/profile-weapons"
import { lookupProfile } from "@/db/profile"
import { squads } from "@/db/schema"
import { getSquadTrackedPuuids } from "@/db/squads"
import { resolveAct, resolveMode } from "@/lib/act-filter"
import type { ShellData } from "@/components/prototype/shell/shell-data"

export interface MatchRowView extends ProfileMatch {
  mapName: string
  agentName: string
  agentIconUrl: string | null
}
export interface TeammateView extends TeammateRow { iconUrl: string | null }

export interface ProfileTabsData {
  riotId: string
  matches: MatchRowView[]
  agents: ProfileAgent[]
  maps: ProfileMap[]
  weapons: ProfileWeapon[]
  teammates: TeammateView[]
  stacks: StackRow[]
}

/** Real local DB data for every stat tab of one Tracked Player (`player` = `name-tag` segment; default = the player with most Matches). Mode/Act follow the shell's `mode`/`act` params. */
export function loadProfileTabsData(shell: ShellData, query: { player?: string; mode?: string; act?: string }): ProfileTabsData {
  const { sqlite, db } = openDatabase()
  try {
    const firstSquad = db.select().from(squads).orderBy(asc(squads.id)).get()!
    const trackedPuuids = getSquadTrackedPuuids(db, firstSquad.id)
    const busiest = [...shell.entries].sort((left, right) => right.matchCount - left.matchCount)[0]
    const segmentOf = (riotId: string) => riotId.replace("#", "-")
    let lookup = lookupProfile(db, trackedPuuids, query.player ?? segmentOf(busiest.riotId))
    if (lookup.kind === "redirect") lookup = lookupProfile(db, trackedPuuids, segmentOf(lookup.riotId))
    if (lookup.kind !== "found") throw new Error(`prototype: no Tracked Player "${query.player}"`)
    const queueId = resolveMode(query.mode, getPlayedModes(db).map((mode) => mode.value))
    const seasonId = resolveAct(query.act, getActSeasonIds(db, queueId))
    const { puuid } = lookup
    const mainAgentIds = getMainAgentIds(db, seasonId, queueId)
    const { teammates, stacks } = getProfileTeammates(db, trackedPuuids, puuid, queueId, seasonId)
    return {
      riotId: lookup.riotId,
      matches: getProfileMatches(db, trackedPuuids, puuid, queueId, seasonId).map((match) => {
        const agent = match.agentId ? getContent(db, "agent", match.agentId) : null
        return { ...match, mapName: (match.mapId && getContent(db, "map", match.mapId)?.name) || "Unknown map", agentName: agent?.name ?? "Unknown agent", agentIconUrl: agent?.iconUrl ?? null }
      }),
      agents: getProfileAgents(db, puuid, queueId, seasonId),
      maps: getProfileMaps(db, puuid, queueId, seasonId),
      weapons: getProfileWeapons(db, puuid, queueId, seasonId),
      teammates: teammates.map((row) => {
        const agentId = mainAgentIds.get(row.puuid)
        return { ...row, iconUrl: agentId ? (getContent(db, "agent", agentId)?.iconUrl ?? null) : null }
      }),
      stacks,
    }
  } finally {
    sqlite.close()
  }
}
