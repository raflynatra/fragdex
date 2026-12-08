import { Suspense } from "react"
import { connection } from "next/server"
import { EmptyBox, LoadingBox } from "@/components/layout/state-box"
import { PlayerCard } from "./player-card"
import { Highlights } from "./highlights"
import { RecentMatches } from "./recent-matches"
import { getActLabel, getContent, getContentName, getMainAgentIds } from "@/content/cache"
import { openDatabase } from "@/db/connection"
import { getActSeasonIds } from "@/db/match-filter"
import { getPlayedModes } from "@/db/modes"
import { getDirectory } from "@/db/directory"
import { carryParams, profileHref, resolveAct, resolveMode } from "@/lib/act-filter"
import { currentTimeMs, homeEmptyKind } from "@/lib/directory"
import { PrototypeEditorHost } from "@/components/prototype/prototype-editor-host"
import { PrototypeSwitcher } from "@/components/prototype/prototype-switcher"

/** Admin card: full portrait (content `imageUrl`); other cards: bust portrait (`extra.bustPortrait`), else the small icon. */
function agentPortraitUrl(db: ReturnType<typeof openDatabase>["db"], agentId: string, isAdmin: boolean): string | null {
  const agentRow = getContent(db, "agent", agentId)
  if (!agentRow) return null
  const bustPortrait = (agentRow.extra as { bustPortrait?: string | null } | null)?.bustPortrait
  return (isAdmin ? agentRow.imageUrl : bustPortrait) ?? agentRow.iconUrl ?? null
}

/** Loading state shaped like the card grid: a wide Admin card, then 4-up cards. */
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

async function TrackedPlayerCards({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { act: rawAct, mode: rawMode, variant } = await searchParams
  await connection() // request-time read: no build-time DB dependence
  const nowMs = currentTimeMs()
  const { sqlite, db } = openDatabase()
  const playedModes = getPlayedModes(db)
  const queueId = resolveMode(rawMode, playedModes.map((mode) => mode.value))
  const modeLabel = playedModes.find((mode) => mode.value === queueId)?.label ?? queueId
  const actSeasonIds = getActSeasonIds(db, queueId)
  const seasonId = resolveAct(rawAct, actSeasonIds)
  const entries = getDirectory(db, nowMs, queueId, seasonId, actSeasonIds[0] ?? null)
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
        mainAgent: agentId ? { portraitUrl: agentPortraitUrl(db, agentId, entry.isAdmin), name: getContentName(db, "agent", agentId) ?? "?" } : null,
        rank: tierId ? { name: getContentName(db, "tier", tierId) ?? "Ranked", iconUrl: tierRow?.imageUrl ?? null, colour: (tierRow?.extra as { color?: string | null } | null)?.color ?? null } : null,
      }]
    }),
  )
  sqlite.close()

  // prototype: opt-in editor variants (?variant=A|B|C)
  const prototypeVariant = typeof variant === "string" ? variant : undefined
  const seed = entries.map((entry) => ({ puuid: entry.puuid, riotId: entry.riotId, isAdmin: entry.isAdmin }))
  const wrap = (node: React.ReactNode) => (prototypeVariant ? <PrototypeEditorHost variant={prototypeVariant} seed={seed}>{node}</PrototypeEditorHost> : node)

  const emptyKind = homeEmptyKind(entries)
  if (emptyKind === "no-players") {
    return wrap(<EmptyBox message="No Tracked Player yet" hint="Add a Riot ID to the config file and start the app." />)
  }
  if (emptyKind === "no-matches") {
    return wrap(<EmptyBox message={`No ${modeLabel} Matches in ${actLabel ?? "this Act"} yet`} hint="Play a Match or switch Act → All-time." />)
  }

  const playedTodayCount = entries.filter((entry) => entry.today).length
  return wrap(
    <>
      <p className="-mt-3 mb-4 text-sm text-muted-foreground">
        {entries.length} Tracked {entries.length === 1 ? "Player" : "Players"} · {playedTodayCount} played today
      </p>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {entries.map((entry) => (
          <PlayerCard
            key={entry.puuid}
            entry={entry}
            href={carryParams(profileHref(entry.riotId), carriedParams)}
            nowMs={nowMs}
            isAllTime={seasonId === "all"}
            mainAgent={cardProps.get(entry.puuid)!.mainAgent}
            rank={cardProps.get(entry.puuid)!.rank}
            rankLabelPrefix={entry.rank?.isPeak ? `Peak${actLabel ? ` · ${actLabel}` : ""}` : null}
          />
        ))}
      </ul>
    </>,
  )
}

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <div className="p-6">
      <h1 className="mb-4 font-display text-2xl font-semibold uppercase tracking-wider">The squad</h1>
      <Suspense><PrototypeSwitcher /></Suspense>
      <Suspense fallback={<PlayerCardsSkeleton />}>
        <TrackedPlayerCards searchParams={searchParams} />
      </Suspense>
      <div className="lg:mt-8 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">
        <Suspense fallback={<LoadingBox className="mt-8 h-32 lg:mt-0" />}>
          <RecentMatches searchParams={searchParams} />
        </Suspense>
        <Suspense fallback={<LoadingBox className="mt-8 h-24 lg:mt-0" />}>
          <Highlights searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  )
}
