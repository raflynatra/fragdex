import Link from "next/link"
import { requireSquadAccess } from "@/lib/squad-access"
import { cn } from "cn"
import { AgentIcon } from "@/components/atoms/agent-icon"
import { getContent, getContentName } from "@/content/cache"
import { openDatabase } from "@/db/connection"
import { getSquadTrackedPuuids } from "@/db/squads"
import { getActSeasonIds } from "@/db/match-filter"
import { getPlayedModes } from "@/db/modes"
import { getRecentMatches } from "@/db/recent-matches"
import { carryParams, matchHref, resolveAct, resolveMode } from "@/lib/act-filter"
import { currentTimeMs } from "@/lib/directory"
import { formatAgo } from "@/lib/sync-chip"
import { SectionHeading } from "@/components/atoms/section-heading"

const resultStyle = {
  W: { label: "Victory", stripe: "bg-win", text: "text-win" },
  L: { label: "Defeat", stripe: "bg-loss", text: "text-loss" },
  D: { label: "Draw", stripe: "bg-draw", text: "text-draw" },
} as const

/** Home "Recent Matches": the Squad's newest counted Matches in the selected Mode and Act. */
export async function RecentMatches({ params, searchParams }: { params: Promise<{ squadSlug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { act: rawAct, mode: rawMode } = await searchParams
  const { squadSlug } = await params
  const { squadId } = await requireSquadAccess(squadSlug)
  const nowMs = currentTimeMs()
  const { sqlite, db } = openDatabase()
  const trackedPuuids = getSquadTrackedPuuids(db, squadId)
  const playedModes = getPlayedModes(db)
  const queueId = resolveMode(rawMode, playedModes.map((mode) => mode.value))
  const actSeasonIds = getActSeasonIds(db, queueId)
  const seasonId = resolveAct(rawAct, actSeasonIds)
  const recentMatches = getRecentMatches(db, trackedPuuids, queueId, seasonId)
  const rows = recentMatches.map((match) => ({
    match,
    map: match.mapId ? { name: getContentName(db, "map", match.mapId) ?? match.mapId, imageUrl: getContent(db, "map", match.mapId)?.imageUrl ?? null } : null,
    agents: match.squad.map((member) => {
      const agentRow = member.agentId ? getContent(db, "agent", member.agentId) : null
      return { puuid: member.puuid, riotId: member.riotId, iconUrl: agentRow?.iconUrl ?? null, name: agentRow?.name ?? "Unknown agent" }
    }),
  }))
  sqlite.close()

  const carriedParams = new URLSearchParams()
  if (typeof rawMode === "string") carriedParams.set("mode", rawMode)
  if (typeof rawAct === "string") carriedParams.set("act", rawAct)

  // No rows = no players or no Matches: the player cards section already shows that one empty state.
  if (rows.length === 0) return null

  return (
    <section aria-labelledby="recent-matches-heading" className="mt-8 lg:mt-0">
      <SectionHeading as="h2" id="recent-matches-heading" className="mb-3">Recent Matches</SectionHeading>
        <ul className="space-y-2">
          {rows.map(({ match, map, agents }) => {
            const style = resultStyle[match.result]
            return (
              <li key={match.matchId} className="relative flex items-center gap-3 overflow-hidden rounded-lg border border-border bg-card p-3 pl-4">
                <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1", style.stripe)} />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {map?.imageUrl ? <img src={map.imageUrl} alt="" className="h-12 w-20 shrink-0 rounded-md object-cover" /> : <span className="h-12 w-20 shrink-0 rounded-md bg-muted" />}
                <div className="min-w-0 flex-1">
                  <p className="font-display font-semibold">
                    <Link
                      href={carryParams(matchHref(squadSlug, match.matchId), carriedParams)}
                      className="rounded-md outline-none before:absolute before:inset-0 hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className={style.text}>{style.label}</span>{" "}
                      <span className="font-mono">{match.roundsWon}-{match.roundsLost}</span>
                      <span className="font-normal text-muted-foreground"> · {map?.name ?? "Unknown map"}</span>
                    </Link>
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{agents.map((agent) => agent.riotId.split("#")[0]).join(", ")}</p>
                </div>
                <div className="flex gap-1">
                  {agents.map((agent) => <AgentIcon key={agent.puuid} iconUrl={agent.iconUrl} name={`${agent.riotId}: ${agent.name}`} />)}
                </div>
                <time dateTime={new Date(match.startedAt).toISOString()} className="w-24 shrink-0 text-right text-xs text-muted-foreground">
                  {formatAgo(match.startedAt, nowMs)}
                </time>
              </li>
            )
          })}
        </ul>
    </section>
  )
}
