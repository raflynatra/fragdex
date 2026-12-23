import { Suspense } from "react"
import { cookies } from "next/headers"
import { requireSquadAccess } from "@/lib/squad-access"
import { EmptyBox, LoadingBox } from "@/components/layout/state-box"
import { RosterTable } from "./roster-table"
import { Highlights } from "./highlights"
import { RecentMatches } from "./recent-matches"
import { getActLabel, getContent, getContentName } from "@/content/cache"
import { openDatabase } from "@/db/connection"
import { getActSeasonIds } from "@/db/match-filter"
import { getPlayedModes } from "@/db/modes"
import { getPlayerCardUrls } from "@/db/player-cards"
import { carryParams, profileHref, resolveAct, resolveMode } from "@/lib/act-filter"
import { linkBannerCookieName } from "@/lib/link-banner"
import { currentTimeMs, homeEmptyKind } from "@/lib/directory"
import { getSquadDirectory, getSquadMainAgentIds, getViewerLinkedPuuid } from "./squad-reads"
import { LinkBanner } from "./link-banner"
import { SectionHeading } from "@/components/atoms/section-heading"

/** Linked Player card: full portrait (content `imageUrl`); other cards: bust portrait (`extra.bustPortrait`), else the small icon. */
function agentPortraitUrl(db: ReturnType<typeof openDatabase>["db"], agentId: string, isFeatured: boolean): string | null {
  const agentRow = getContent(db, "agent", agentId)
  if (!agentRow) return null
  const bustPortrait = (agentRow.extra as { bustPortrait?: string | null } | null)?.bustPortrait
  return (isFeatured ? agentRow.imageUrl : bustPortrait) ?? agentRow.iconUrl ?? null
}

/** Loading state shaped like the roster table. */
function RosterSkeleton() {
  return <LoadingBox className="h-96" />
}

/** Page title: the Squad's name, with its player count, Mode, Act and how many played today; under it, the not-linked banner. */
async function HomeTitle({ params, searchParams }: { params: Promise<{ squadSlug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { act: rawAct, mode: rawMode } = await searchParams
  const { squadSlug } = await params
  const { squadId, name, user, role } = await requireSquadAccess(squadSlug)
  const isBannerDismissed = (await cookies()).has(linkBannerCookieName(squadId, user.id))
  const linkedPuuid = getViewerLinkedPuuid(squadId, user.id)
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
  const isBannerShown = linkedPuuid === null && entries.length > 0 && !isBannerDismissed // no players: Home's empty state speaks
  const carriedParams = new URLSearchParams()
  if (typeof rawMode === "string") carriedParams.set("mode", rawMode)
  if (typeof rawAct === "string") carriedParams.set("act", rawAct)
  return (
    <div className="mb-5">
      {/* Dismissing the banner moves focus here for screen readers; a title is not a control, so no focus box. */}
      <SectionHeading as="h1" className="outline-none">{name}</SectionHeading>
      <p className="mt-1 text-sm text-muted-foreground">
        {entries.length} Tracked {entries.length === 1 ? "Player" : "Players"} · {modeLabel} · {actLabel}
        {playedTodayCount > 0 && <> · <span className="text-primary">{playedTodayCount} played today</span></>}
      </p>
      {isBannerShown && <LinkBanner squadSlug={squadSlug} settingsHref={role === "owner" ? carryParams(`/s/${squadSlug}/settings?tab=members`, carriedParams) : null} />}
    </div>
  )
}

async function TrackedPlayerCards({ params, searchParams }: { params: Promise<{ squadSlug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { act: rawAct, mode: rawMode } = await searchParams
  const { squadSlug } = await params
  const { squadId, user, role } = await requireSquadAccess(squadSlug)
  const nowMs = currentTimeMs()
  const { sqlite, db } = openDatabase()
  const linkedPuuid = getViewerLinkedPuuid(squadId, user.id)
  const playedModes = getPlayedModes(db)
  const queueId = resolveMode(rawMode, playedModes.map((mode) => mode.value))
  const modeLabel = playedModes.find((mode) => mode.value === queueId)?.label ?? queueId
  const actSeasonIds = getActSeasonIds(db, queueId)
  const seasonId = resolveAct(rawAct, actSeasonIds)
  const entries = getSquadDirectory(squadId, queueId, seasonId, actSeasonIds[0] ?? null).toSorted((entryA, entryB) => Number(entryB.puuid === linkedPuuid) - Number(entryA.puuid === linkedPuuid))
  const carriedParams = new URLSearchParams()
  if (typeof rawMode === "string") carriedParams.set("mode", rawMode)
  if (typeof rawAct === "string") carriedParams.set("act", rawAct)
  const mainAgents = getSquadMainAgentIds(squadId, queueId, seasonId)
  const actLabel = seasonId !== "all" && seasonId !== null ? getActLabel(db, seasonId) : null
  const playerCardUrls = getPlayerCardUrls(db, entries.map((entry) => entry.puuid))
  const cardProps = new Map(
    entries.map((entry) => {
      const agentId = mainAgents.get(entry.puuid)
      const tierId = entry.rank ? String(entry.rank.tierId) : null
      const tierRow = tierId ? getContent(db, "tier", tierId) : null
      return [entry.puuid, {
        pictureUrl: playerCardUrls.get(entry.puuid) ?? (agentId ? agentPortraitUrl(db, agentId, entry.puuid === linkedPuuid) : null),
        mainAgentName: agentId ? (getContentName(db, "agent", agentId) ?? "?") : null,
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
    pictureUrl: cardProps.get(entry.puuid)!.pictureUrl,
    mainAgentName: cardProps.get(entry.puuid)!.mainAgentName,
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
