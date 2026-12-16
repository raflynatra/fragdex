import { Suspense } from "react"
import { requireSquadAccess } from "@/lib/squad-access"
import { EmptyBox, LoadingBox } from "@/components/layout/state-box"
import { getActLabel, getContent } from "@/content/cache"
import { openDatabase } from "@/db/connection"
import { getSquadTrackedPuuids } from "@/db/squads"
import { getRecords, type SquadRecord } from "@/db/records"
import { getAwards } from "@/db/awards"
import { getActSeasonIds } from "@/db/match-filter"
import { getPlayedModes } from "@/db/modes"
import { matchHref, resolveAct, resolveMode } from "@/lib/act-filter"
import { currentTimeMs } from "@/lib/directory"
import { resolveAgentIcons } from "@/components/squad/holder-icon"
import { AwardsTable } from "./awards-table"
import { MvpHero } from "./mvp-hero"
import { RecordCard } from "./record-card"

const SINCE_TRACKING = "since tracking began"

async function Records({ params, searchParams }: { params: Promise<{ squadSlug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { act: rawAct, mode: rawMode } = await searchParams
  const { squadSlug } = await params
  const { squadId } = await requireSquadAccess(squadSlug)
  const { sqlite, db } = openDatabase()
  const trackedPuuids = getSquadTrackedPuuids(db, squadId)
  const records = getRecords(db, trackedPuuids)
  const maps = new Map<string, { name: string | null; imageUrl: string | null }>()
  for (const record of Object.values(records)) {
    if (!record?.mapId) continue
    const mapRow = getContent(db, "map", record.mapId)
    maps.set(record.mapId, { name: mapRow?.name ?? null, imageUrl: mapRow?.imageUrl ?? null })
  }
  const agentIcons = resolveAgentIcons(db, Object.values(records).map((record) => record?.agentId ?? null))
  sqlite.close()

  const carriedParams = new URLSearchParams()
  if (typeof rawMode === "string") carriedParams.set("mode", rawMode)
  if (typeof rawAct === "string") carriedParams.set("act", rawAct)
  const query = carriedParams.toString()
  const hrefOf = (record: SquadRecord) => `${matchHref(squadSlug, record.matchId)}${query ? `?${query}` : ""}`

  const cards = [
    { key: "mostKills", title: "Most kills in a Match", format: (value: number) => String(value) },
    { key: "highestAcs", title: "Highest ACS in a Match", format: (value: number) => String(Math.round(value)) },
    { key: "bestDayRr", title: "Best day by net RR", format: (value: number) => `+${value} RR`, note: SINCE_TRACKING },
    { key: "longestWinStreak", title: "Longest win streak", format: (value: number) => `${value} wins` },
    { key: "mostFirstBloods", title: "Most First Bloods in a Match", format: (value: number) => String(value) },
  ] as const
  const shown = cards.filter((card) => records[card.key])
  if (shown.length === 0) {
    return <EmptyBox message="No Records yet" hint="They appear once the squad has a Competitive Match." />
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {shown.map((card) => {
        const record = records[card.key]!
        return (
          <RecordCard
            key={card.key}
            title={card.title}
            value={card.format(record.value)}
            note={"note" in card ? card.note : undefined}
            record={record}
            mapName={record.mapId ? (maps.get(record.mapId)?.name ?? null) : null}
            mapImageUrl={record.mapId ? (maps.get(record.mapId)?.imageUrl ?? null) : null}
            href={hrefOf(record)}
            agentIcons={agentIcons}
          />
        )
      })}
    </ul>
  )
}

async function AwardsSection({ params, searchParams }: { params: Promise<{ squadSlug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { act: rawAct, mode: rawMode } = await searchParams
  const { squadSlug } = await params
  const { squadId } = await requireSquadAccess(squadSlug)
  const nowMs = currentTimeMs()
  const { sqlite, db } = openDatabase()
  const trackedPuuids = getSquadTrackedPuuids(db, squadId)
  const playedModes = getPlayedModes(db)
  const queueId = resolveMode(rawMode, playedModes.map((mode) => mode.value))
  const seasonId = resolveAct(rawAct, getActSeasonIds(db, queueId))
  const awards = getAwards(db, trackedPuuids, nowMs, queueId, seasonId)
  const agentIcons = resolveAgentIcons(db, awards.awards.flatMap((award) => [...award.holders, ...award.chasing]).map((player) => player.agentId))
  sqlite.close()
  const carriedParams = new URLSearchParams()
  if (typeof rawMode === "string") carriedParams.set("mode", rawMode)
  if (typeof rawAct === "string") carriedParams.set("act", rawAct)
  return <AwardsTable squadSlug={squadSlug} awards={awards} query={carriedParams.toString()} agentIcons={agentIcons} />
}

export default function SquadPage({ params, searchParams }: PageProps<"/s/[squadSlug]/squad">) {
  return (
    <div className="space-y-4 p-6">
      <h1 className="font-display text-2xl font-semibold uppercase tracking-wider">Squad</h1>
      <Suspense fallback={<LoadingBox className="h-40" />}>
        <MvpSection params={params} searchParams={searchParams} />
      </Suspense>
      <section aria-labelledby="records-heading" className="space-y-3">
        <h2 id="records-heading" className="font-display text-lg font-semibold uppercase tracking-wider">Records</h2>
        <p className="text-sm text-muted-foreground">All-time, Competitive.</p>
        <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
          <Records params={params} searchParams={searchParams} />
        </Suspense>
      </section>
      <section aria-labelledby="awards-heading" className="space-y-3">
        <h2 id="awards-heading" className="font-display text-lg font-semibold uppercase tracking-wider">Awards</h2>
        <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
          <AwardsSection params={params} searchParams={searchParams} />
        </Suspense>
      </section>
    </div>
  )
}

async function MvpSection({ params, searchParams }: { params: Promise<{ squadSlug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { act: rawAct, mode: rawMode } = await searchParams
  const { squadSlug } = await params
  const { squadId } = await requireSquadAccess(squadSlug)
  const nowMs = currentTimeMs()
  const { sqlite, db } = openDatabase()
  const trackedPuuids = getSquadTrackedPuuids(db, squadId)
  const queueId = resolveMode(rawMode, getPlayedModes(db).map((mode) => mode.value))
  const seasonId = resolveAct(rawAct, getActSeasonIds(db, queueId))
  const awards = getAwards(db, trackedPuuids, nowMs, queueId, seasonId)
  const actLabel = seasonId !== "all" && seasonId !== null ? (getActLabel(db, seasonId) ?? "this Act") : "All-time"
  const agentIcons = resolveAgentIcons(db, awards.awards.flatMap((award) => [...award.holders, ...award.chasing, ...award.third]).map((player) => player.agentId))
  sqlite.close()
  const carriedParams = new URLSearchParams()
  if (typeof rawMode === "string") carriedParams.set("mode", rawMode)
  if (typeof rawAct === "string") carriedParams.set("act", rawAct)
  return <MvpHero squadSlug={squadSlug} awards={awards} actLabel={actLabel} query={carriedParams.toString()} agentIcons={agentIcons} />
}
