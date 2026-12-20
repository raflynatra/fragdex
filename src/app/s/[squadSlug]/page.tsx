import { Suspense } from "react"
import { requireSquadAccess } from "@/lib/squad-access"
import { EmptyBox, LoadingBox } from "@/components/layout/state-box"
import { PlayerCard } from "./player-card"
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

/** Loading state shaped like the card grid: a wide featured card, then 4-up cards. */
function PlayerCardsSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <LoadingBox className="h-48 sm:col-span-2" />
      <LoadingBox className="h-48" />
      <LoadingBox className="h-48" />
      <LoadingBox className="h-48" />
      <LoadingBox className="h-48" />
    </div>
  )
}

async function TrackedPlayerCards({ params, searchParams }: { params: Promise<{ squadSlug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { act: rawAct, mode: rawMode } = await searchParams
  const { squadSlug } = await params
  const { squadId, user, role } = await requireSquadAccess(squadSlug)
  const nowMs = currentTimeMs()
  const { sqlite, db } = openDatabase()
  const trackedPuuids = getSquadTrackedPuuids(db, squadId)
  const linkedPuuid = getLinkedPlayer(db, squadId, user.id)
  const playedModes = getPlayedModes(db)
  const queueId = resolveMode(rawMode, playedModes.map((mode) => mode.value))
  const modeLabel = playedModes.find((mode) => mode.value === queueId)?.label ?? queueId
  const actSeasonIds = getActSeasonIds(db, queueId)
  const seasonId = resolveAct(rawAct, actSeasonIds)
  const entries = getDirectory(db, trackedPuuids, nowMs, queueId, seasonId, actSeasonIds[0] ?? null).sort((entryA, entryB) => Number(entryB.puuid === linkedPuuid) - Number(entryA.puuid === linkedPuuid))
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

  const playedTodayCount = entries.filter((entry) => entry.today).length
  return (
    <>
      <p className="-mt-3 mb-4 text-sm text-muted-foreground">
        {entries.length} Tracked {entries.length === 1 ? "Player" : "Players"} · {playedTodayCount} played today
      </p>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {entries.map((entry) => (
          <PlayerCard
            key={entry.puuid}
            entry={entry}
            isLinkedPlayer={entry.puuid === linkedPuuid}
            href={carryParams(profileHref(squadSlug, entry.riotId), carriedParams)}
            nowMs={nowMs}
            isAllTime={seasonId === "all"}
            mainAgent={cardProps.get(entry.puuid)!.mainAgent}
            rank={cardProps.get(entry.puuid)!.rank}
            rankLabelPrefix={entry.rank?.isPeak ? `Peak${actLabel ? ` · ${actLabel}` : ""}` : null}
          />
        ))}
      </ul>
    </>
  )
}

export default function Home({ params, searchParams }: PageProps<"/s/[squadSlug]">) {
  return (
    <div className="p-6">
      <SectionHeading as="h1" className="mb-4">The squad</SectionHeading>
      <Suspense fallback={<PlayerCardsSkeleton />}>
        <TrackedPlayerCards params={params} searchParams={searchParams} />
      </Suspense>
      <div className="lg:mt-8 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">
        <Suspense fallback={<LoadingBox className="mt-8 h-32 lg:mt-0" />}>
          <RecentMatches params={params} searchParams={searchParams} />
        </Suspense>
        <Suspense fallback={<LoadingBox className="mt-8 h-24 lg:mt-0" />}>
          <Highlights params={params} searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  )
}
