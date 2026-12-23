import { Suspense } from "react"
import { requireSquadAccess } from "@/lib/squad-access"
import { LoadingBox } from "@/components/layout/state-box"
import { SectionHeading } from "@/components/atoms/section-heading"
import { AWARD_ROWS } from "@/components/squad/award-rows"
import { resolveAgentIcons } from "@/components/squad/holder-icon"
import { getPlayerCardUrls } from "@/db/player-cards"
import { getActLabel, getContent } from "@/content/cache"
import { getAwards, type AwardKey } from "@/db/awards"
import { openDatabase } from "@/db/connection"
import { getActSeasonIds } from "@/db/match-filter"
import { getPlayedModes } from "@/db/modes"
import { getRecords, type SquadRecord, type SquadRecords } from "@/db/records"
import { getSquadTrackedPuuids } from "@/db/squads"
import { matchHref, resolveAct, resolveMode } from "@/lib/act-filter"
import { currentTimeMs, RANK_PLACEMENT_MATCHES } from "@/lib/directory"
import { computeSquadMvp, MVP_POINTS, squadMvpPlaces } from "@/lib/squad-mvp"
import { TrophyCabinet, type CabinetHolder, type CabinetRecord } from "./trophy-cabinet"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

const RECORD_DEFS: { key: keyof SquadRecords; title: string; format: (value: number) => string; detail?: "ending" | "since tracking began" }[] = [
  { key: "mostKills", title: "Most kills in a Match", format: (value) => `${value} kills` },
  { key: "highestAcs", title: "Highest ACS in a Match", format: (value) => `${Math.round(value)} ACS` },
  { key: "mostFirstBloods", title: "Most First Bloods in a Match", format: (value) => `${value} First Bloods` },
  { key: "bestDayRr", title: "Best day by net RR", format: (value) => `+${value} RR`, detail: "since tracking began" },
  { key: "longestWinStreak", title: "Longest win streak", format: (value) => `${value} wins`, detail: "ending" },
]

const shortDate = (timestampMs: number) => new Date(timestampMs).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })

async function Cabinet({ params, searchParams }: { params: Promise<{ squadSlug: string }>; searchParams: SearchParams }) {
  const { act: rawAct, mode: rawMode } = await searchParams
  const { squadSlug } = await params
  const { squadId } = await requireSquadAccess(squadSlug)
  const nowMs = currentTimeMs()
  const { sqlite, db } = openDatabase()
  try {
    const trackedPuuids = getSquadTrackedPuuids(db, squadId)
    const queueId = resolveMode(rawMode, getPlayedModes(db).map((mode) => mode.value))
    const seasonId = resolveAct(rawAct, getActSeasonIds(db, queueId))
    const awards = getAwards(db, trackedPuuids, nowMs, queueId, seasonId)
    const records = getRecords(db, trackedPuuids)
    const recordList = RECORD_DEFS.flatMap((definition) => (records[definition.key] ? [{ definition, record: records[definition.key] as SquadRecord }] : []))
    const mapNames = new Map(recordList.flatMap(({ record }) => (record.mapId ? [[record.mapId, getContent(db, "map", record.mapId)?.name ?? null] as const] : [])))
    const agentIcons = resolveAgentIcons(db, [...awards.awards.flatMap((award) => [...award.holders, ...award.chasing, ...award.third]).map((player) => player.agentId), ...recordList.map(({ record }) => record.agentId)])

    const carriedParams = new URLSearchParams()
    if (typeof rawMode === "string") carriedParams.set("mode", rawMode)
    if (typeof rawAct === "string") carriedParams.set("act", rawAct)
    const query = carriedParams.toString()

    const standings = computeSquadMvp(awards)
    const leaderPoints = squadMvpPlaces(standings)[0]?.[0]?.points
    const unrankedPuuids = new Set(awards.unranked.map((player) => player.puuid))
    const awardValue = (awardKey: AwardKey) => {
      const value = awards.awards.find((award) => award.key === awardKey)?.value
      return value === null || value === undefined ? "—" : AWARD_ROWS[awardKey].format(value)
    }
    const placementsByPuuid = new Map<string, CabinetHolder["placements"]>()
    for (const award of awards.awards) {
      for (const [place, players] of [["2nd", award.chasing], ["3rd", award.third]] as const) {
        for (const player of players) placementsByPuuid.set(player.puuid, [...(placementsByPuuid.get(player.puuid) ?? []), { key: award.key, place }])
      }
    }
    const byPuuid = new Map<string, CabinetHolder>()
    for (const standing of standings) {
      byPuuid.set(standing.puuid, { ...standing, isMvp: standing.points > 0 && standing.points === leaderPoints, isUnranked: false, awards: standing.awardsHeld.map((key) => ({ key, value: awardValue(key) })), placements: placementsByPuuid.get(standing.puuid) ?? [], records: [] })
    }
    for (const { definition, record } of recordList) {
      const holder = byPuuid.get(record.puuid) ?? { puuid: record.puuid, riotId: record.riotId, agentId: record.agentId, points: 0, isMvp: false, isUnranked: unrankedPuuids.has(record.puuid), awards: [], placements: [], records: [] }
      const mapName = record.mapId ? (mapNames.get(record.mapId) ?? record.mapId) : null
      const cabinetRecord: CabinetRecord = {
        key: definition.key,
        title: definition.title,
        value: definition.format(record.value),
        href: `${matchHref(squadSlug, record.matchId)}${query ? `?${query}` : ""}`,
        context: [mapName, `${definition.detail === "ending" ? "ending " : ""}${shortDate(record.startedAt)}`, definition.detail === "since tracking began" ? definition.detail : null].filter(Boolean).join(" · "),
      }
      holder.records.push(cabinetRecord)
      byPuuid.set(record.puuid, holder)
    }
    const holders = [...byPuuid.values()]
      .filter((holder) => holder.awards.length > 0 || holder.placements.length > 0 || holder.records.length > 0)
      .sort((first, second) => Number(first.isUnranked) - Number(second.isUnranked) || Number(second.isMvp) - Number(first.isMvp) || second.awards.length + second.records.length - first.awards.length - first.records.length || second.points - first.points)
    const actLabel = seasonId !== "all" && seasonId !== null ? (getActLabel(db, seasonId) ?? "this Act") : "All-time"
    return (
      <>
        <div className="space-y-1 text-sm text-muted-foreground">
          <p>Awards: {actLabel}, {awards.rankedCount} ranked {awards.rankedCount === 1 ? "player" : "players"}. Records: all-time, Competitive.</p>
          <p>
            <span className="font-semibold text-foreground">Points rule.</span> Each Award gives {MVP_POINTS.first} pts for 1st, {MVP_POINTS.second} for 2nd and {MVP_POINTS.third} for 3rd; players sharing a placement each get its points.
            Only players with {RANK_PLACEMENT_MATCHES}+ Matches in this Mode and Act are ranked, so under that a player can&apos;t lead an Award or the standing.
          </p>
        </div>
        <SectionHeading as="h2">Trophy cabinet</SectionHeading>
        <TrophyCabinet squadSlug={squadSlug} holders={holders} unranked={awards.unranked} query={query} agentIcons={agentIcons} cardUrls={getPlayerCardUrls(db, trackedPuuids)} />
      </>
    )
  } finally {
    sqlite.close()
  }
}

export default function SquadPage({ params, searchParams }: PageProps<"/s/[squadSlug]/squad">) {
  return (
    <div className="space-y-4 px-4 py-4 sm:px-6 sm:py-6">
      <SectionHeading as="h1">Squad</SectionHeading>
      <Suspense fallback={<LoadingBox className="h-40" />}>
        <Cabinet params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
