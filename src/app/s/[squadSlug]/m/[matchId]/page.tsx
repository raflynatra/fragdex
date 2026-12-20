import Link from "next/link"
import { squadHref } from "@/lib/act-filter"
import { notFound } from "next/navigation"
import { requireSquadAccess } from "@/lib/squad-access"
import { cn } from "cn"
import { getContent, getContentName } from "@/content/cache"
import { openDatabase } from "@/db/connection"
import { getSquadTrackedPuuids } from "@/db/squads"
import { getMatchDetail } from "@/db/match-detail"
import { getMatchEconomy } from "@/db/match-economy"
import { getMatchRounds, parseRoundParam } from "@/db/match-rounds"
import { MODE_LABELS } from "@/db/modes"
import { RankEmblem } from "@/components/atoms/rank-emblem"
import { currentTimeMs, isToday } from "@/lib/directory"
import { formatAgo } from "@/lib/sync-chip"
import { MatchEconomyTab } from "./economy"
import { MatchRoundsTab } from "./rounds"
import { MatchScoreboard, type AgentInfo, type RankInfo } from "./scoreboard"

// Reads params per request; nothing to prerender.
export const instant = false;

const EXCLUDED_MATCH_LABEL = "Excluded from stats"

const formatMinutes = (lengthMs: number | null) => (lengthMs === null ? "—" : `${Math.round(lengthMs / 60000)} min`)

const relativeDay = (startedAt: number, nowMs: number) =>
  isToday(startedAt, nowMs) ? "Today" : isToday(startedAt + 86_400_000, nowMs) ? "Yesterday" : new Date(startedAt).toLocaleDateString("en-GB")

export default async function MatchPage(props: PageProps<"/s/[squadSlug]/m/[matchId]">) {
  const { squadSlug, matchId } = await props.params;
  const { tab, round } = await props.searchParams;
  const isEconomyTab = tab === "economy"
  const isRoundsTab = tab === "rounds" // anything else falls back to the Scoreboard
  const { squadId } = await requireSquadAccess(squadSlug)
  const { sqlite, db } = openDatabase()
  const trackedPuuids = getSquadTrackedPuuids(db, squadId)
  const match = getMatchDetail(db, trackedPuuids, decodeURIComponent(matchId))
  const mapRow = match?.mapId ? getContent(db, "map", match.mapId) : null
  const tiers = new Map<number, RankInfo>()
  const agents = new Map<string, AgentInfo>()
  const addTier = (tierId: number | null) => {
    if (!tierId || tiers.has(tierId)) return
    tiers.set(tierId, { name: getContentName(db, "tier", String(tierId)), iconUrl: getContent(db, "tier", String(tierId))?.imageUrl ?? null })
  }
  for (const team of match?.teams ?? []) {
    addTier(team.averageTierId)
    for (const player of team.players) {
      addTier(player.tierId)
      if (!player.agentId || agents.has(player.agentId)) continue
      const agentRow = getContent(db, "agent", player.agentId)
      agents.set(player.agentId, { name: agentRow?.name ?? getContentName(db, "agent", player.agentId) ?? "Unknown agent", iconUrl: agentRow?.iconUrl ?? null, portraitUrl: agentRow?.imageUrl ?? null })
    }
  }
  const economy = match && isEconomyTab ? getMatchEconomy(db, match) : null
  const rounds = match && isRoundsTab ? getMatchRounds(db, match, parseRoundParam(round, match.roundsPlayed)) : null
  sqlite.close()
  if (!match) notFound()

  const [squadTeam, enemyTeam] = match.teams
  const isDraw = !squadTeam.won && !enemyTeam.won
  const result = isDraw ? "DRAW" : squadTeam.won ? "VICTORY" : "DEFEAT"
  const resultColour = isDraw ? "text-draw" : squadTeam.won ? "text-win" : "text-loss"
  const nowMs = currentTimeMs()
  const matchBase = `${squadHref(squadSlug)}/m/${matchId}`

  const clock = new Date(match.startedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
  const teamRanks = [{ label: "Your team", team: squadTeam, colour: "text-primary" }, { label: "Enemy", team: enemyTeam, colour: "text-slate-400" }]

  return (
    <div className="space-y-4 px-4 py-4 sm:px-6 sm:py-6">
      <header
        className="rounded-lg border border-border bg-cover bg-center p-4 sm:p-6"
        style={mapRow?.imageUrl ? { backgroundImage: `linear-gradient(to right, rgb(10 14 20 / 0.95), rgb(10 14 20 / 0.62)), url(${mapRow.imageUrl})` } : undefined}
      >
        <p className="text-xs font-medium uppercase tracking-wider text-primary">
          {MODE_LABELS[match.queueId] ?? match.queueId} · {relativeDay(match.startedAt, nowMs)} {clock} · {formatAgo(match.startedAt, nowMs)} · {formatMinutes(match.lengthMs)}
        </p>
        <div className="mt-1 flex flex-wrap items-baseline gap-x-5">
          <h1 className="whitespace-nowrap font-display text-4xl font-bold uppercase leading-tight sm:text-6xl">
            <span className={resultColour}>{result}</span>{" "}
            <span className="font-mono">
              <span className="text-primary">{squadTeam.roundsWon}</span> : <span className="text-slate-400">{squadTeam.roundsLost}</span>
            </span>
          </h1>
          <p className="font-display text-lg font-semibold uppercase tracking-wider sm:text-xl">{mapRow?.name ?? match.mapId ?? "Unknown map"}</p>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1">
          {teamRanks.map(({ label, team, colour }) => {
            const tier = team.averageTierId === null ? null : tiers.get(team.averageTierId)
            return (
              <span key={label} className="inline-flex items-center gap-2 whitespace-nowrap">
                <span className={cn("text-xs font-medium uppercase tracking-wider", colour)}>{label}</span>
                {tier && <RankEmblem iconUrl={tier.iconUrl} name={tier.name ?? "Rank"} size={24} />}
                <span className="text-sm text-muted-foreground">{tier?.name ? `avg ${tier.name}` : "Unranked"}</span>
              </span>
            )
          })}
        </div>
        {match.isExcluded && (
          <p role="note" className="mt-2 inline-block rounded border border-border px-2 py-0.5 text-xs">{EXCLUDED_MATCH_LABEL}</p>
        )}
      </header>
      <nav aria-label="Match sections" className="flex gap-4 border-b border-border">
        {[{ label: "Scoreboard", href: `${matchBase}`, isActive: !isEconomyTab && !isRoundsTab }, { label: "Rounds", href: `${matchBase}?tab=rounds`, isActive: isRoundsTab }, { label: "Economy", href: `${matchBase}?tab=economy`, isActive: isEconomyTab }].map((tabLink) => (
          <Link
            key={tabLink.label}
            href={tabLink.href}
            aria-current={tabLink.isActive ? "page" : undefined}
            className={cn("-mb-px flex min-h-11 items-center border-b-2 px-2 text-sm", tabLink.isActive ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}
          >
            {tabLink.label}
          </Link>
        ))}
      </nav>
      {rounds ? <MatchRoundsTab matchBase={matchBase} rounds={rounds} agents={agents} /> : economy ? <MatchEconomyTab economy={economy} /> : <MatchScoreboard squadSlug={squadSlug} match={match} tiers={tiers} agents={agents} />}
    </div>
  )
}
