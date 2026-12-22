import { and, eq, exists, inArray, ne, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/sqlite-core"
import type { openDatabase } from "./connection"
import { playerMatchFilter } from "./match-filter"
import { kills, matches, matchPlayers, playerAliases, players } from "./schema"
import { parseRiotIdSegment } from "@/lib/profile"

type Db = ReturnType<typeof openDatabase>["db"]

export type ProfileLookup =
  | { kind: "found"; puuid: string; riotId: string }
  | { kind: "redirect"; riotId: string }
  | { kind: "not-found" }

/** Resolve a `name-tag` segment: current Riot ID is found, an old one (alias) redirects to the current, anything else (or a removed player) is not found. */
export function lookupProfile(db: Db, trackedPuuids: string[], segment: string): ProfileLookup {
  const requestedRiotId = parseRiotIdSegment(segment)
  if (!requestedRiotId) return { kind: "not-found" }
  const player = db.select({ puuid: players.puuid, riotId: players.riotId }).from(playerAliases)
    .innerJoin(players, eq(players.puuid, playerAliases.puuid))
    .where(and(eq(playerAliases.riotId, requestedRiotId.toLowerCase()), inArray(players.puuid, trackedPuuids))).get()
  if (!player) return { kind: "not-found" }
  return player.riotId.toLowerCase() === requestedRiotId.toLowerCase()
    ? { kind: "found", puuid: player.puuid, riotId: player.riotId }
    : { kind: "redirect", riotId: player.riotId }
}

export interface ProfileHeroData {
  /** Highest tier reached in the filter (Act or all-time); null with no tier data. */
  peakTierId: number | null
  /** Map and agent of the newest counted Match in the filter. */
  lastMatch: { mapId: string | null; agentId: string | null } | null
  tabCounts: { matches: number; agents: number; maps: number; weapons: number; teammates: number }
}

/** Hero extras and tab counts for one player in `seasonId` (or "all"), counted Competitive-style Matches only. */
export function getProfileHeroData(db: Db, trackedPuuids: string[], puuid: string, queueId: string, seasonId: string | "all" | null): ProfileHeroData {
  const filter = playerMatchFilter(queueId, seasonId)
  const own = and(eq(matchPlayers.puuid, puuid), filter)
  const summary = db.select({
    peak: sql<number | null>`max(${matchPlayers.tierId})`,
    matchCount: sql<number>`count(*)`,
    agents: sql<number>`count(distinct ${matchPlayers.agentId})`,
    maps: sql<number>`count(distinct ${matches.mapId})`,
  }).from(matchPlayers).innerJoin(matches, eq(matches.matchId, matchPlayers.matchId)).where(own).get()!
  const lastMatch = db.select({ mapId: matches.mapId, agentId: matchPlayers.agentId })
    .from(matchPlayers).innerJoin(matches, eq(matches.matchId, matchPlayers.matchId))
    .where(own).orderBy(sql`${matches.startedAt} desc`).limit(1).get() ?? null
  const weapons = db.select({ count: sql<number>`count(distinct ${kills.weaponId})` }).from(kills)
    .innerJoin(matches, eq(matches.matchId, kills.matchId))
    .where(and(eq(kills.killerPuuid, puuid), eq(kills.weaponType, "Weapon"), filter)).get()!
  // Teammates: other active Tracked Players on the same team in a shared counted Match.
  // `exists` per player stops at their first shared Match; a count(distinct) would probe every Match of the filter.
  const mate = alias(matchPlayers, "mate")
  const teammates = db.select({ count: sql<number>`count(*)` }).from(players)
    .where(and(inArray(players.puuid, trackedPuuids), ne(players.puuid, puuid), exists(
      db.select({ matchId: matchPlayers.matchId }).from(matchPlayers)
        .innerJoin(matches, eq(matches.matchId, matchPlayers.matchId))
        .innerJoin(mate, and(eq(mate.matchId, matchPlayers.matchId), eq(mate.teamId, matchPlayers.teamId), eq(mate.puuid, players.puuid)))
        .where(own),
    ))).get()!
  return {
    peakTierId: summary.peak || null,
    lastMatch,
    tabCounts: { matches: summary.matchCount, agents: summary.agents, maps: summary.maps, weapons: weapons.count, teammates: teammates.count },
  }
}
