import { getContent } from "@/content/cache"
import { and, eq, isNotNull, max, sql } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { playerMatchFilter } from "./match-filter"
import { kills, matches } from "./schema"

type Db = ReturnType<typeof openDatabase>["db"]

/** Valorant positions are centimetres (docs/api/api-contracts.md, api-findings.md). */
const CM_PER_METRE = 100
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const isUnknownName = (name: string) => !name || UUID_PATTERN.test(name)

export interface ProfileWeapon {
  weaponId: string
  /** Falls back to the Match JSON name, then the id, when absent from the content cache. */
  name: string
  category: string | null
  artUrl: string | null
  kills: number
  /** The player's deaths where the killer's weapon was this one. */
  deaths: number
  /** kills / deaths; kills when deaths is 0; null when both are 0. */
  kd: number | null
  /** Share of the player's weapon kills, 0-100. */
  share: number
  /** Metres; null when no kill with this weapon had a killer position. */
  longestKillM: number | null
}

/** One row per `type == "Weapon"` weapon `puuid` killed with, most kills first (ties by weapon id). Excluded Matches never count. */
export function getProfileWeapons(db: Db, puuid: string, queueId: string, seasonId: string | "all" | null): ProfileWeapon[] {
  const rows = db.select({
    weaponId: kills.weaponId, weaponName: sql<string | null>`max(${kills.weaponName})`, kills: sql<number>`count(*)`, longestCm: max(kills.distanceCm),
  }).from(kills).innerJoin(matches, eq(matches.matchId, kills.matchId))
    .where(and(eq(kills.killerPuuid, puuid), eq(kills.weaponType, "Weapon"), isNotNull(kills.weaponId), playerMatchFilter(queueId, seasonId)))
    .groupBy(kills.weaponId).all()
  const deathRows = db.select({ weaponId: kills.weaponId, deaths: sql<number>`count(*)` }).from(kills).innerJoin(matches, eq(matches.matchId, kills.matchId))
    .where(and(eq(kills.victimPuuid, puuid), eq(kills.weaponType, "Weapon"), isNotNull(kills.weaponId), playerMatchFilter(queueId, seasonId)))
    .groupBy(kills.weaponId).all()
  const deathsByWeapon = new Map(deathRows.map((row) => [row.weaponId!, row.deaths]))
  const kdOf = (killCount: number, deaths: number) => (deaths === 0 ? (killCount === 0 ? null : killCount) : killCount / deaths)
  const totalKills = rows.reduce((total, row) => total + row.kills, 0)
  const mapped = rows
    .map((row) => {
      const content = getContent(db, "weapon", row.weaponId!)
      const rawCategory = (content?.extra as { category?: string | null } | null)?.category ?? null
      return {
        weaponId: row.weaponId!,
        name: content?.name ?? row.weaponName ?? row.weaponId!,
        category: rawCategory?.replace(/^.*::/, "") ?? null, // "EEquippableCategory::Rifle" -> "Rifle"
        artUrl: content?.imageUrl ?? null,
        kills: row.kills,
        deaths: deathsByWeapon.get(row.weaponId!) ?? 0,
        kd: kdOf(row.kills, deathsByWeapon.get(row.weaponId!) ?? 0),
        share: (row.kills / totalKills) * 100,
        longestKillM: row.longestCm === null ? null : row.longestCm / CM_PER_METRE,
      }
    })
  // Weapons without content or a readable name (raw UUID) collapse into one "Unknown weapon" row.
  const known = mapped.filter((weapon) => !isUnknownName(weapon.name))
  const unknown = mapped.filter((weapon) => isUnknownName(weapon.name))
  const unknownKills = unknown.reduce((total, weapon) => total + weapon.kills, 0)
  const unknownDeaths = unknown.reduce((total, weapon) => total + weapon.deaths, 0)
  const longestUnknown = unknown.reduce<number | null>((longest, weapon) => (weapon.longestKillM === null ? longest : Math.max(longest ?? 0, weapon.longestKillM)), null)
  const combined = unknown.length === 0 ? known : [...known, {
    weaponId: "unknown", name: "Unknown weapon", category: null, artUrl: null, kills: unknownKills, deaths: unknownDeaths, kd: kdOf(unknownKills, unknownDeaths), share: (unknownKills / totalKills) * 100, longestKillM: longestUnknown,
  }]
  return combined.sort((left, right) => right.kills - left.kills || (left.weaponId < right.weaponId ? -1 : 1))
}
