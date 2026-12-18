import { connection } from "next/server"
import { asc } from "drizzle-orm"
import { getActLabel, getContent } from "@/content/cache"
import { openDatabase } from "@/db/connection"
import { getAwards, type AwardKey, type AwardPlayer, type Awards } from "@/db/awards"
import { getActSeasonIds } from "@/db/match-filter"
import { getPlayedModes } from "@/db/modes"
import { getRecords, type SquadRecord, type SquadRecords } from "@/db/records"
import { squads } from "@/db/schema"
import { getSquadTrackedPuuids } from "@/db/squads"
import { resolveAct, resolveMode } from "@/lib/act-filter"
import { currentTimeMs } from "@/lib/directory"
import { computeSquadMvp, type MvpStanding } from "@/lib/squad-mvp"
import { resolveAgentIcons, type AgentIcons } from "@/components/squad/holder-icon"

export type Medals = { gold: AwardKey[]; silver: AwardKey[]; bronze: AwardKey[] }

export type SquadPrototypeData = {
  squadSlug: string
  actLabel: string
  awards: Awards
  standings: MvpStanding[]
  medalsByPuuid: Record<string, Medals>
  records: SquadRecords
  maps: Record<string, string>
  agentIcons: AgentIcons
}

/** Real local DB data for the Squad page, through the same queries as the production page (first Squad, `?mode=` / `?act=` honoured). */
export async function loadSquadData(rawMode: string | undefined, rawAct: string | undefined): Promise<SquadPrototypeData> {
  await connection()
  const { sqlite, db } = openDatabase()
  try {
    const squad = db.select().from(squads).orderBy(asc(squads.id)).get()
    if (!squad) throw new Error("prototype needs a Squad in the local DB (FRAGDEX_DB_PATH)")
    const trackedPuuids = getSquadTrackedPuuids(db, squad.id)
    const queueId = resolveMode(rawMode, getPlayedModes(db).map((mode) => mode.value))
    const seasonId = resolveAct(rawAct, getActSeasonIds(db, queueId))
    const awards = getAwards(db, trackedPuuids, currentTimeMs(), queueId, seasonId)
    const records = getRecords(db, trackedPuuids)
    const recordList = Object.values(records).filter((record): record is SquadRecord => record !== null)
    const maps: Record<string, string> = {}
    for (const record of recordList) {
      if (record.mapId) maps[record.mapId] = getContent(db, "map", record.mapId)?.name ?? record.mapId
    }
    const medalsByPuuid: Record<string, Medals> = {}
    const medalsOf = (player: AwardPlayer) => (medalsByPuuid[player.puuid] ??= { gold: [], silver: [], bronze: [] })
    for (const award of awards.awards) {
      award.holders.forEach((player) => medalsOf(player).gold.push(award.key))
      award.chasing.forEach((player) => medalsOf(player).silver.push(award.key))
      award.third.forEach((player) => medalsOf(player).bronze.push(award.key))
    }
    return {
      squadSlug: squad.slug,
      actLabel: seasonId !== "all" && seasonId !== null ? (getActLabel(db, seasonId) ?? "this Act") : "All-time",
      awards,
      standings: computeSquadMvp(awards),
      medalsByPuuid,
      records,
      maps,
      agentIcons: resolveAgentIcons(db, [...awards.awards.flatMap((award) => [...award.holders, ...award.chasing, ...award.third]), ...recordList].map((player) => player.agentId)),
    }
  } finally {
    sqlite.close()
  }
}
