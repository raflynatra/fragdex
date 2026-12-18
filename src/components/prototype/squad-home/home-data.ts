import { connection } from "next/server"
import { getActLabel, getContent, getContentName, getMainAgentIds } from "@/content/cache"
import { openDatabase } from "@/db/connection"
import { getAwards, type AwardKey } from "@/db/awards"
import { getDirectory, type DirectoryEntry } from "@/db/directory"
import { getActSeasonIds } from "@/db/match-filter"
import { getPlayedModes } from "@/db/modes"
import { getRecentMatches, type RecentMatch } from "@/db/recent-matches"
import { squads } from "@/db/schema"
import { getLinkedPlayer, getSquadTrackedPuuids } from "@/db/squads"
import { AWARD_ROWS } from "@/components/squad/award-rows"
import { matchHref, profileHref, resolveAct, resolveMode } from "@/lib/act-filter"
import type { ShellData } from "@/components/prototype/shell/shell-data"

export type HomePlayer = {
  entry: DirectoryEntry
  href: string
  isYou: boolean
  agent: { name: string; portraitUrl: string | null } | null
  rank: { name: string; iconUrl: string | null; colour: string | null } | null
}
export type HomeMatch = RecentMatch & { href: string; map: { name: string; imageUrl: string | null } | null; agents: { puuid: string; name: string; iconUrl: string | null; riotId: string }[] }
export type HomeHighlight = { key: AwardKey; name: string; stat: string; holders: string[]; value: string; icon: (typeof AWARD_ROWS)[AwardKey]["icon"]; holderHref: string | null }
export type HomeData = {
  nowMs: number
  squadName: string
  windowLabel: string
  modeLabel: string
  isAllTime: boolean
  players: HomePlayer[]
  matches: HomeMatch[]
  highlights: HomeHighlight[]
}

/** Real DB data for the Home variants: the same queries the production page uses, for the shell's stand-in Squad. Mode/Act come from `?mode=&act=` like production. */
export async function loadHomeData(shell: ShellData, query: Record<string, string | string[] | undefined>): Promise<HomeData> {
  await connection()
  const nowMs = Date.now()
  const { sqlite, db } = openDatabase()
  try {
    const squadRow = db.select().from(squads).all().find((row) => row.slug === shell.squad.slug)!
    const tracked = getSquadTrackedPuuids(db, squadRow.id)
    const linkedPuuid = getLinkedPlayer(db, squadRow.id, squadRow.ownerUserId!)
    const modes = getPlayedModes(db)
    const queueId = resolveMode(query.mode, modes.map((mode) => mode.value))
    const actSeasonIds = getActSeasonIds(db, queueId)
    const seasonId = resolveAct(query.act, actSeasonIds)
    const isAllTime = seasonId === "all"
    const actLabel = seasonId && !isAllTime ? getActLabel(db, seasonId) : null
    const directory = getDirectory(db, tracked, nowMs, queueId, seasonId, actSeasonIds[0] ?? null)
    const mainAgents = getMainAgentIds(db, seasonId, queueId)
    const players: HomePlayer[] = directory.map((entry) => {
      const agentId = mainAgents.get(entry.puuid)
      const agentRow = agentId ? getContent(db, "agent", agentId) : null
      const tierRow = entry.rank ? getContent(db, "tier", String(entry.rank.tierId)) : null
      const bust = (agentRow?.extra as { bustPortrait?: string | null } | null)?.bustPortrait
      return {
        entry,
        href: profileHref(shell.squad.slug, entry.riotId),
        isYou: entry.puuid === linkedPuuid,
        agent: agentRow ? { name: agentRow.name ?? "?", portraitUrl: bust ?? agentRow.iconUrl ?? null } : null,
        rank: entry.rank ? { name: getContentName(db, "tier", String(entry.rank.tierId)) ?? "Ranked", iconUrl: tierRow?.imageUrl ?? null, colour: (tierRow?.extra as { color?: string | null } | null)?.color ?? null } : null,
      }
    })
    const matches: HomeMatch[] = getRecentMatches(db, tracked, queueId, seasonId).map((match) => ({
      ...match,
      href: matchHref(shell.squad.slug, match.matchId),
      map: match.mapId ? { name: getContentName(db, "map", match.mapId) ?? match.mapId, imageUrl: getContent(db, "map", match.mapId)?.imageUrl ?? null } : null,
      agents: match.squad.map((member) => {
        const agentRow = member.agentId ? getContent(db, "agent", member.agentId) : null
        return { puuid: member.puuid, riotId: member.riotId, name: agentRow?.name ?? "Unknown agent", iconUrl: agentRow?.iconUrl ?? null }
      }),
    }))
    const windowLabel = isAllTime ? "All-time" : (actLabel ?? "this Act")
    const highlights: HomeHighlight[] = getAwards(db, tracked, nowMs, queueId, seasonId).awards
      .filter((award) => (["topFragger", "climber", "winner"] as AwardKey[]).includes(award.key) && award.holders.length > 0)
      .map((award) => {
        const row = AWARD_ROWS[award.key]
        return { key: award.key, name: row.name, stat: award.key === "climber" ? "gained" : row.stat, icon: row.icon, holders: award.holders.map((holder) => holder.riotId), value: award.value === null ? "" : row.format(award.value), holderHref: profileHref(shell.squad.slug, award.holders[0].riotId) }
      })
    return { nowMs, squadName: shell.squad.name, windowLabel, modeLabel: modes.find((mode) => mode.value === queueId)?.label ?? queueId, isAllTime, players, matches, highlights }
  } finally {
    sqlite.close()
  }
}
