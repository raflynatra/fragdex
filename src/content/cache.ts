import { and, desc, eq, isNotNull, sql } from "drizzle-orm"
import { content, matches, matchPlayers, rawMatches } from "@/db/schema"
import { readRawMatch, type Database } from "@/worker/normalize/raw-store"
import { fetchContentRows } from "./valorant-api"

type ContentKind = typeof content.$inferSelect["kind"]

// Only the Match JSON fields the fallbacks read (the web side may not import the Henrik schemas, ADR-3).
interface MatchJsonNames {
  metadata: { season: { id: string; short: string }; map: { id: string; name: string } }
  players: { agent: { id: string; name: string }; tier: { id: number; name: string } }[]
  kills: { weapon: { id: string | null; name: string | null } | null }[]
}

/**
 * Refreshes the content cache when the newest stored Match has a game_version the cache was not built for
 * (or the cache is empty). All five endpoints are fetched before anything is written, so a failure keeps the
 * previous cache; the error is returned, not thrown.
 */
export async function refreshContentIfStale(db: Database, fetchImpl: typeof fetch = fetch) {
  const newestMatch = db.select({ gameVersion: matches.gameVersion }).from(matches)
    .where(isNotNull(matches.gameVersion)).orderBy(desc(matches.startedAt)).get()
  const cached = db.select({ gameVersion: content.gameVersion }).from(content).limit(1).get()
  const targetVersion = newestMatch?.gameVersion ?? null
  if (cached && (targetVersion === null || cached.gameVersion === targetVersion)) return { refreshed: false as const }
  try {
    const rows = await fetchContentRows(fetchImpl)
    db.transaction((transaction) => {
      transaction.delete(content).run()
      transaction.insert(content).values(rows.map((row) => ({ ...row, gameVersion: targetVersion }))).run()
    })
    return { refreshed: true as const, rows: rows.length }
  } catch (error) {
    return { refreshed: false as const, error: error instanceof Error ? error.message : String(error) }
  }
}

export function getContent(db: Database, kind: ContentKind, id: string) {
  return db.select().from(content).where(and(eq(content.kind, kind), eq(content.id, id))).get() ?? null
}

// Fallback names come from the newest stored Match JSON that mentions the id.
const FALLBACK_SCAN_LIMIT = 50
function nameInMatch(kind: ContentKind, id: string, match: MatchJsonNames): string | null {
  switch (kind) {
    case "agent": return match.players.find((player) => player.agent.id === id)?.agent.name ?? null
    case "map": return match.metadata.map.id === id ? match.metadata.map.name : null
    case "season": return match.metadata.season.id === id ? match.metadata.season.short : null
    case "tier": return match.players.find((player) => String(player.tier.id) === id)?.tier.name ?? null
    case "weapon": return match.kills.find((kill) => kill.weapon?.id === id)?.weapon?.name ?? null
  }
}

/** Name for a content id: the cached row, else the name stored in Match JSON, else null. */
export function getContentName(db: Database, kind: ContentKind, id: string): string | null {
  const cachedName = getContent(db, kind, id)?.name
  if (cachedName) return cachedName
  const recentMatches = db.select({ matchId: rawMatches.matchId }).from(rawMatches)
    .orderBy(desc(rawMatches.fetchedAt)).limit(FALLBACK_SCAN_LIMIT).all()
  for (const { matchId } of recentMatches) {
    const name = nameInMatch(kind, id, readRawMatch(db, matchId) as MatchJsonNames)
    if (name) return name
  }
  return null
}

/** Act label such as "V26 · ACT VI": Episode name, then Act name. Falls back to the Match JSON `season.short`. */
export function getActLabel(db: Database, seasonId: string): string | null {
  const season = getContent(db, "season", seasonId)
  if (!season?.name) return getContentName(db, "season", seasonId)
  const parentUuid = (season.extra as { parentUuid?: string | null } | null)?.parentUuid
  const episodeName = parentUuid ? getContent(db, "season", parentUuid)?.name : null
  return episodeName ? `${episodeName} · ${season.name}` : season.name
}

/** Per player: the agent they played most in the newest Act with a counted Match (competitive, non-custom, non-remake). */
export function getMainAgentIds(db: Database, queueId: string = "competitive"): Map<string, string> {
  const counted = and(eq(matches.queueId, queueId), eq(matches.isCustom, false), eq(matches.isRemake, false))
  const newestMatch = db.select({ seasonId: matches.seasonId }).from(matches)
    .where(and(counted, isNotNull(matches.seasonId))).orderBy(desc(matches.startedAt)).get()
  if (!newestMatch?.seasonId) return new Map()
  const playCount = sql<number>`count(*)`
  const rows = db.select({ puuid: matchPlayers.puuid, agentId: matchPlayers.agentId, playCount })
    .from(matchPlayers).innerJoin(matches, eq(matches.matchId, matchPlayers.matchId))
    .where(and(counted, eq(matches.seasonId, newestMatch.seasonId), isNotNull(matchPlayers.agentId)))
    .groupBy(matchPlayers.puuid, matchPlayers.agentId)
    .orderBy(desc(playCount), matchPlayers.agentId).all()
  const mainAgentIds = new Map<string, string>()
  for (const row of rows) if (!mainAgentIds.has(row.puuid)) mainAgentIds.set(row.puuid, row.agentId!)
  return mainAgentIds
}
