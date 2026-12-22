import { cache, Suspense } from "react"
import { requireSquadAccess } from "@/lib/squad-access"
import { EmptyBox, LoadingBox } from "@/components/layout/state-box"
import { RosterTable } from "./roster-table"
import { Highlights } from "./highlights"
import { RecentMatches } from "./recent-matches"
import { getActLabel, getContent, getContentName, getMainAgentIds } from "@/content/cache"
import { openDatabase } from "@/db/connection"
import { getLinkedPlayer, getSquadTrackedPuuids } from "@/db/squads"
import { getActSeasonIds } from "@/db/match-filter"
import { getPlayedModes } from "@/db/modes"
import { getDirectory } from "@/db/directory"
import { carryParams, profileHref, resolveAct, resolveMode } from "@/lib/act-filter"
import { currentTimeMs, homeEmptyKind } from "@/lib/directory"
import { SectionHeading } from "@/components/atoms/section-heading"

/** Linked Player card: full portrait (content `imageUrl`); other cards: bust portrait (`extra.bustPortrait`), else the small icon. */
function agentPortraitUrl(db: ReturnType<typeof openDatabase>["db"], agentId: string, isFeatured: boolean): string | null {
  const agentRow = getContent(db, "agent", agentId)
  if (!agentRow) return null
  const bustPortrait = (agentRow.extra as { bustPortrait?: string | null } | null)?.bustPortrait
  return (isFeatured ? agentRow.imageUrl : bustPortrait) ?? agentRow.iconUrl ?? null
}

/** One directory read per render pass, shared by the title and the roster. The arguments stay primitives: `cache` compares them by identity. */
const getSquadDirectory = cache((squadId: number, queueId: string, seasonId: string | null, newestSeasonId: string | null) => {
  const { sqlite, db } = openDatabase()
  const entries = getDirectory(db, getSquadTrackedPuuids(db, squadId), currentTimeMs(), queueId, seasonId, newestSeasonId)
  sqlite.close()
  return entries
})

/** Loading state shaped like the roster table. */
function RosterSkeleton() {
  return <LoadingBox className="h-96" />
}

/** Page title: the Squad's name, with its player count, Mode, Act and how many played today. */
async function HomeTitle({ params, searchParams }: { params: Promise<{ squadSlug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { act: rawAct, mode: rawMode } = await searchParams
  const { squadSlug } = await params
  const { squadId, name } = await requireSquadAccess(squadSlug)
  const { sqlite, db } = openDatabase()
  const playedModes = getPlayedModes(db)
  const queueId = resolveMode(rawMode, playedModes.map((mode) => mode.value))
  const modeLabel = playedModes.find((mode) => mode.value === queueId)?.label ?? queueId
  const actSeasonIds = getActSeasonIds(db, queueId)
  const seasonId = resolveAct(rawAct, actSeasonIds)
  const entries = getSquadDirectory(squadId, queueId, seasonId, actSeasonIds[0] ?? null)
  const actLabel = seasonId === "all" || seasonId === null ? "All-time" : (getActLabel(db, seasonId) ?? "this Act")
  sqlite.close()
  const playedTodayCount = entries.filter((entry) => entry.today).length
  return (
    <div className="mb-5">
      <SectionHeading as="h1">{name}</SectionHeading>
      <p className="mt-1 text-sm text-muted-foreground">
        {entries.length} Tracked {entries.length === 1 ? "Player" : "Players"} · {modeLabel} · {actLabel}
        {playedTodayCount > 0 && <> · <span className="text-primary">{playedTodayCount} played today</span></>}
      </p>
    </div>
  )
}

async function TrackedPlayerCards({ params, searchParams }: { params: Promise<{ squadSlug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { act: rawAct, mode: rawMode } = await searchParams
  const { squadSlug } = await params
  const { squadId, user, role } = await requireSquadAccess(squadSlug)
  const nowMs = currentTimeMs()
  const { sqlite, db } = openDatabase()
  const linkedPuuid = getLinkedPlayer(db, squadId, user.id)
  const playedModes = getPlayedModes(db)
  const queueId = resolveMode(rawMode, playedModes.map((mode) => mode.value))
  const modeLabel = playedModes.find((mode) => mode.value === queueId)?.label ?? queueId
  const actSeasonIds = getActSeasonIds(db, queueId)
  const seasonId = resolveAct(rawAct, actSeasonIds)
  const entries = getSquadDirectory(squadId, queueId, seasonId, actSeasonIds[0] ?? null).toSorted((entryA, entryB) => Number(entryB.puuid === linkedPuuid) - Number(entryA.puuid === linkedPuuid))
  const carriedParams = new URLSearchParams()
  if (typeof rawMode === "string") carriedParams.set("mode", rawMode)
  if (typeof rawAct === "string") carriedParams.set("act", rawAct)
  const mainAgents = getMainAgentIds(db, seasonId, queueId)
  const actLabel = seasonId !== "all" && seasonId !== null ? getActLabel(db, seasonId) : null
  const cardProps = new Map(
    entries.map((entry) => {
      const agentId = mainAgents.get(entry.puuid)
      const tierId = entry.rank ? String(entry.rank.tierId) : null
      const tierRow = tierId ? getContent(db, "tier", tierId) : null
      return [entry.puuid, {
        mainAgent: agentId ? { portraitUrl: agentPortraitUrl(db, agentId, entry.puuid === linkedPuuid), name: getContentName(db, "agent", agentId) ?? "?" } : null,
        rank: tierId ? { name: getContentName(db, "tier", tierId) ?? "Ranked", iconUrl: tierRow?.imageUrl ?? null, colour: (tierRow?.extra as { color?: string | null } | null)?.color ?? null } : null,
      }]
    }),
  )
  sqlite.close()

  const emptyKind = homeEmptyKind(entries)
  if (emptyKind === "no-players") {
    return <EmptyBox message="No Tracked Player yet" hint={role === "owner" ? "Use the account menu (top right) and choose Settings." : "Ask the Owner to add players."} />
  }
  if (emptyKind === "no-matches") {
    return <EmptyBox message={`No ${modeLabel} Matches in ${actLabel ?? "this Act"} yet`} hint="Play a Match or switch Act → All-time." />
  }

  const rows = entries.map((entry) => ({
    entry,
    isLinkedPlayer: entry.puuid === linkedPuuid,
    href: carryParams(profileHref(squadSlug, entry.riotId), carriedParams),
    mainAgent: cardProps.get(entry.puuid)!.mainAgent,
    rank: cardProps.get(entry.puuid)!.rank,
    rankLabelPrefix: entry.rank?.isPeak ? `Peak${actLabel ? ` · ${actLabel}` : ""}` : null,
  }))
  return (
    <section aria-labelledby="players-heading">
      <SectionHeading as="h2" id="players-heading" className="mb-3">Players</SectionHeading>
      <RosterTable rows={rows} nowMs={nowMs} />
    </section>
  )
}

export default function Home({ params, searchParams }: PageProps<"/s/[squadSlug]">) {
  return (
    <div className="p-6">
      <Suspense fallback={<LoadingBox className="mb-5 h-14" />}>
        <HomeTitle params={params} searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<LoadingBox className="mb-6 h-24" />}>
        <Highlights params={params} searchParams={searchParams} />
      </Suspense>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Suspense fallback={<RosterSkeleton />}>
          <TrackedPlayerCards params={params} searchParams={searchParams} />
        </Suspense>
        <Suspense fallback={<LoadingBox className="h-32" />}>
          <RecentMatches params={params} searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  )
}
