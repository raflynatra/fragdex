import Link from "next/link"
import { connection } from "next/server"
import { cn } from "cn"
import { AgentIcon } from "@/components/atoms/agent-icon"
import { EmptyBox } from "@/components/layout/state-box"
import { getActLabel, getContent, getContentName } from "@/content/cache"
import { openDatabase } from "@/db/connection"
import { getActSeasonIds } from "@/db/match-filter"
import { getPlayedModes } from "@/db/modes"
import { getRecentMatches } from "@/db/recent-matches"
import { carryParams, resolveAct, resolveMode } from "@/lib/act-filter"
import { currentTimeMs } from "@/lib/directory"
import { formatAgo } from "@/lib/sync-chip"

const resultStyle = {
  W: { label: "Victory", stripe: "bg-win", text: "text-win" },
  L: { label: "Defeat", stripe: "bg-loss", text: "text-loss" },
  D: { label: "Draw", stripe: "bg-draw", text: "text-draw" },
} as const

/** Home "Recent Matches": the Squad's newest counted Matches in the selected Mode and Act. */
export async function RecentMatches({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { act: rawAct, mode: rawMode } = await searchParams
  await connection() // request-time read: no build-time DB dependence
  const nowMs = currentTimeMs()
  const { sqlite, db } = openDatabase()
  const playedModes = getPlayedModes(db)
  const queueId = resolveMode(rawMode, playedModes.map((mode) => mode.value))
  const modeLabel = playedModes.find((mode) => mode.value === queueId)?.label ?? queueId
  const actSeasonIds = getActSeasonIds(db, queueId)
  const seasonId = resolveAct(rawAct, actSeasonIds)
  const actLabel = seasonId !== "all" && seasonId !== null ? getActLabel(db, seasonId) : null
  const recentMatches = getRecentMatches(db, queueId, seasonId)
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

  return (
    <section aria-labelledby="recent-matches-heading" className="mt-8">
      <h2 id="recent-matches-heading" className="mb-3 text-lg font-semibold">Recent Matches</h2>
      {rows.length === 0 ? (
        <EmptyBox message={`No ${modeLabel} Matches in ${actLabel ?? "this Act"} yet`} hint="Play a Match or switch Act → All-time." />
      ) : (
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
                      href={carryParams(`/m/${encodeURIComponent(match.matchId)}`, carriedParams)}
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
      )}
    </section>
  )
}
