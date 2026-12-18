import { getContent } from "@/content/cache"
import { and, eq, isNotNull } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { playerMatchFilter } from "./match-filter"
import { matches, matchPlayers, matchTeams } from "./schema"

type Db = ReturnType<typeof openDatabase>["db"]

export interface AgentStats {
  agentId: string
  matches: number
  /** Share of the player's counted Matches, 0-100. */
  share: number
  /** Draws excluded; null on zero division. */
  winPercent: number | null
  kd: number | null
  acs: number | null
  adr: number | null
  /** 0-100. */
  hsPercent: number | null
}

const ratio = (numerator: number, denominator: number, scale = 1) => (denominator > 0 ? (numerator / denominator) * scale : null)

/** One entry per agent `puuid` played in `seasonId` (or "all"), most played first (ties by agent id, same order as getMainAgentIds, so the first is the main agent). Excluded Matches never count. */
export function getProfileAgentStats(db: Db, puuid: string, queueId: string, seasonId: string | "all" | null): AgentStats[] {
  const rows = db.select({
    agentId: matchPlayers.agentId, rounds: matches.roundsPlayed, score: matchPlayers.score, kills: matchPlayers.kills,
    deaths: matchPlayers.deaths, damage: matchPlayers.damageDealt, headshots: matchPlayers.headshots,
    bodyshots: matchPlayers.bodyshots, legshots: matchPlayers.legshots,
    won: matchTeams.won, roundsWon: matchTeams.roundsWon, roundsLost: matchTeams.roundsLost,
  }).from(matchPlayers)
    .innerJoin(matches, eq(matches.matchId, matchPlayers.matchId))
    .innerJoin(matchTeams, and(eq(matchTeams.matchId, matchPlayers.matchId), eq(matchTeams.teamId, matchPlayers.teamId)))
    .where(and(eq(matchPlayers.puuid, puuid), playerMatchFilter(queueId, seasonId), isNotNull(matchPlayers.agentId))).all()
  return [...Map.groupBy(rows, (row) => row.agentId!)]
    .map(([agentId, agentRows]) => {
      const sum = (pick: (row: (typeof rows)[number]) => number) => agentRows.reduce((total, row) => total + pick(row), 0)
      const wins = agentRows.filter((row) => row.won && row.roundsWon !== row.roundsLost).length
      const losses = agentRows.filter((row) => !row.won && row.roundsWon !== row.roundsLost).length
      return {
        agentId,
        matches: agentRows.length,
        share: ratio(agentRows.length, rows.length, 100)!,
        winPercent: ratio(wins, wins + losses, 100),
        kd: ratio(sum((row) => row.kills), sum((row) => row.deaths)),
        acs: ratio(sum((row) => row.score), sum((row) => row.rounds)),
        adr: ratio(sum((row) => row.damage), sum((row) => row.rounds)),
        hsPercent: ratio(sum((row) => row.headshots), sum((row) => row.headshots + row.bodyshots + row.legshots), 100),
      }
    })
    .sort((left, right) => right.matches - left.matches || (left.agentId < right.agentId ? -1 : 1))
}

export interface ProfileAgent extends AgentStats {
  name: string
  role: string | null
  iconUrl: string | null
  /** Bust portrait, falling back to the full portrait. */
  portraitUrl: string | null
}

/** Agent stats joined with cached agent art and names. */
export function getProfileAgents(db: Db, puuid: string, queueId: string, seasonId: string | "all" | null): ProfileAgent[] {
  return getProfileAgentStats(db, puuid, queueId, seasonId).map((stats) => {
    const row = getContent(db, "agent", stats.agentId)
    const extra = row?.extra as { role?: string | null; bustPortrait?: string | null } | null
    return { ...stats, name: row?.name ?? stats.agentId, role: extra?.role ?? null, iconUrl: row?.iconUrl ?? null, portraitUrl: extra?.bustPortrait ?? row?.imageUrl ?? null }
  })
}
