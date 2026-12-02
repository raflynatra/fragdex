import { notFound } from "next/navigation"
import { connection } from "next/server"
import { cn } from "cn"
import { getContent, getContentName } from "@/content/cache"
import { openDatabase } from "@/db/connection"
import { getMatchDetail, type MatchDetailTeam } from "@/db/match-detail"
import { MatchScoreboard } from "./scoreboard"

// Reads params per request; nothing to prerender.
export const instant = false;

// PLACEHOLDER: wording for Excluded Matches is open question Q5; replace once decided.
const EXCLUDED_MATCH_LABEL = "Excluded from stats"

const formatLength = (lengthMs: number | null) =>
  lengthMs === null ? "—" : `${Math.floor(lengthMs / 60000)}:${String(Math.floor((lengthMs % 60000) / 1000)).padStart(2, "0")}`

export default async function MatchPage(props: PageProps<"/m/[matchId]">) {
  const { matchId } = await props.params;
  await connection() // request-time read: no build-time DB dependence
  const { sqlite, db } = openDatabase()
  const match = getMatchDetail(db, decodeURIComponent(matchId))
  const mapRow = match?.mapId ? getContent(db, "map", match.mapId) : null
  const tierNames = new Map<number, string | null>()
  for (const team of match?.teams ?? []) {
    if (team.averageTierId !== null) tierNames.set(team.averageTierId, getContentName(db, "tier", String(team.averageTierId)))
  }
  sqlite.close()
  if (!match) notFound()

  const [squadTeam, enemyTeam] = match.teams
  const isDraw = !squadTeam.won && !enemyTeam.won
  const result = isDraw ? "DRAW" : squadTeam.won ? "VICTORY" : "DEFEAT"
  const resultColour = isDraw ? "text-draw" : squadTeam.won ? "text-win" : "text-loss"
  const tierNameOf = (team: MatchDetailTeam) => (team.averageTierId === null ? null : (tierNames.get(team.averageTierId) ?? null))

  return (
    <div className="space-y-4 p-6">
      <header
        className="rounded-lg border border-border bg-cover bg-center p-6"
        style={mapRow?.imageUrl ? { backgroundImage: `linear-gradient(rgb(0 0 0 / 0.65), rgb(0 0 0 / 0.65)), url(${mapRow.imageUrl})` } : undefined}
      >
        <p className="text-sm text-muted-foreground">
          {match.queueId} · {new Date(match.startedAt).toLocaleString("en-GB")} · {formatLength(match.lengthMs)}
        </p>
        <h1 className={cn("font-display text-3xl font-bold", resultColour)}>
          {result} <span className="font-mono">{squadTeam.roundsWon}-{squadTeam.roundsLost}</span>
        </h1>
        <p className="text-sm">{mapRow?.name ?? match.mapId ?? "Unknown map"} · {match.roundsPlayed} Rounds</p>
        {match.isExcluded && (
          <p role="note" className="mt-2 inline-block rounded border border-border px-2 py-0.5 text-xs">{EXCLUDED_MATCH_LABEL}</p>
        )}
      </header>
      <MatchScoreboard match={match} tierNameOf={tierNameOf} />
    </div>
  )
}
