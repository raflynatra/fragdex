import type { ReactNode } from "react"
import Link from "next/link"
import { Crown } from "lucide-react"
import { cn } from "cn"
import { AgentIcon } from "@/components/atoms/agent-icon"
import { RankEmblem } from "@/components/atoms/rank-emblem"
import type { MatchDetail, MatchDetailPlayer, MatchDetailTeam } from "@/db/match-detail"
import { profileHref } from "@/lib/act-filter"
import { formatAcs, formatKd } from "@/lib/format-stat"
import { DataTable, type Column } from "@/components/data-table/data-table"
import { SectionHeading } from "@/components/atoms/section-heading"

export interface RankInfo { name: string | null; iconUrl: string | null }
export interface AgentInfo { name: string; iconUrl: string | null; portraitUrl: string | null }
interface Lookups { tiers: Map<number, RankInfo>; agents: Map<string, AgentInfo> }

const formatOptional = (value: number | null) => (value === null ? "—" : value.toFixed(0))
const formatHs = (hsPercent: number | null) => (hsPercent === null ? "—" : `${Math.round(hsPercent)}%`)

const COLUMN_GUIDE = "ACS average combat score · +/- kills minus deaths · ADR average damage per round · HS% headshot rate · PS Performance Score · FB first bloods · FD first deaths · MK rounds with 3+ kills"

const withSign = (value: number) => `${value > 0 ? "+" : ""}${value}`

/** Table pattern B: Player, ACS and K/D/A stay in the row at every width, the rest show from lg (below, the row's expander). */
function scoreboardColumns(squadSlug: string, lookups: Lookups): Column<MatchDetailPlayer>[] {
  const numeric = (key: string, label: string, priority: 1 | 2 | 3, cell: (player: MatchDetailPlayer) => ReactNode, width: string): Column<MatchDetailPlayer> =>
    ({ key, label, priority, align: "right", width, cell })
  return [
    {
      key: "player", label: "Player", priority: 1,
      cell: (player) => {
        const agent = player.agentId ? lookups.agents.get(player.agentId) : undefined
        return (
          <span className="flex min-w-0 items-center gap-2 sm:gap-3">
            <AgentIcon iconUrl={agent?.iconUrl ?? null} name={agent?.name ?? "Unknown agent"} className="shrink-0" />
            <span className="flex min-w-0 flex-col">
              {player.isTracked ? (
                <Link href={profileHref(squadSlug, player.riotId)} title={player.riotId} className="truncate font-medium text-primary hover:underline">{player.riotId}</Link>
              ) : (
                <span title={player.riotId} className="truncate">{player.riotId}</span>
              )}
              <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                {agent?.name && <span className="truncate">{agent.name}</span>}
                {player.isMatchMvp && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded bg-amber-400/15 px-1.5 font-semibold uppercase text-amber-400">
                    <Crown aria-hidden className="size-3" /><span className="max-sm:sr-only">Match MVP</span>
                  </span>
                )}
                {player.isTeamMvp && (
                  <span className="shrink-0 rounded bg-muted px-1.5 font-semibold uppercase text-muted-foreground">
                    <span className="max-sm:sr-only">Team MVP</span><span aria-hidden className="sm:hidden">TM</span>
                  </span>
                )}
              </span>
            </span>
          </span>
        )
      },
    },
    numeric("acs", "ACS", 1, (player) => formatAcs(player.acs), "w-12"),
    numeric("kda", "K/D/A", 1, (player) => <span className="whitespace-nowrap">{player.kills}/{player.deaths}/{player.assists}</span>, "w-20"),
    numeric("plusMinus", "+/-", 3, (player) => withSign(player.plusMinus), "w-12"),
    numeric("kd", "K/D", 3, (player) => formatKd(player.kd), "w-12"),
    numeric("adr", "ADR", 3, (player) => formatOptional(player.adr), "w-12"),
    numeric("ps", "PS", 3, (player) => formatOptional(player.performanceScore), "w-12"),
    numeric("hs", "HS%", 3, (player) => formatHs(player.hsPercent), "w-12"),
    numeric("fb", "FB", 3, (player) => player.firstBloods, "w-10"),
    numeric("fd", "FD", 3, (player) => player.firstDeaths, "w-10"),
    numeric("mk", "MK", 3, (player) => player.multiKills, "w-10"),
    {
      key: "rank", label: "Rank", priority: 3, width: "w-12",
      cell: (player) => {
        const tier = player.tierId ? lookups.tiers.get(player.tierId) : undefined
        return tier ? <RankEmblem iconUrl={tier.iconUrl} name={tier.name ?? "Rank"} size={24} /> : "—"
      },
    },
  ]
}

function TeamTable({ squadSlug, team, label, labelColour, tiers, agents }: { squadSlug: string; team: MatchDetailTeam; label: string; labelColour: string } & Lookups) {
  return (
    <section aria-label={label} className="space-y-2">
      <h2 className={cn("font-display text-sm font-semibold uppercase tracking-wider", labelColour)}>{label} · {team.roundsWon}</h2>
      <DataTable
        label={`${label} scoreboard`}
        columns={scoreboardColumns(squadSlug, { tiers, agents })}
        rows={team.players}
        rowKey={(player) => player.puuid}
        rowLabel={(player) => player.riotId}
        isRowTracked={(player) => player.isTracked}
      />
    </section>
  )
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <dt className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</dt>
      <dd className="font-mono text-lg font-semibold">{value}</dd>
    </div>
  )
}

/** Squad cards plus both Team tables. */
export function MatchScoreboard({ squadSlug, match, tiers, agents }: { squadSlug: string; match: MatchDetail } & Lookups) {
  const [squadTeam, enemyTeam] = match.teams
  const lobby = [...squadTeam.players, ...enemyTeam.players].sort((firstPlayer, secondPlayer) => (secondPlayer.acs ?? -1) - (firstPlayer.acs ?? -1))
  const knownRrChanges = match.squad.map((player) => player.rrChange).filter((rrChange): rrChange is number => rrChange !== null)
  const totalRrChange = knownRrChanges.reduce((sum, rrChange) => sum + rrChange, 0)
  return (
    <>
      {match.squad.length > 0 && (
        <section aria-labelledby="squad-heading">
          <div className="mb-2 flex items-baseline justify-between">
            <SectionHeading as="h2" id="squad-heading">Your squad in this match</SectionHeading>
            {knownRrChanges.length > 0 && (
              <span className={cn("font-mono text-sm font-semibold", totalRrChange < 0 ? "text-loss" : "text-win")}>
                {totalRrChange > 0 ? "+" : ""}{totalRrChange} RR
              </span>
            )}
          </div>
          <ul className="grid gap-3 lg:grid-cols-2">
            {match.squad.map((player) => {
              const agent = player.agentId ? agents.get(player.agentId) : undefined
              const lobbyPosition = lobby.findIndex((lobbyPlayer) => lobbyPlayer.puuid === player.puuid) + 1
              return (
                <li key={player.puuid} className="relative overflow-hidden rounded-lg border border-border bg-card p-4">
                  {agent?.portraitUrl && (
                    // eslint-disable-next-line @next/next/no-img-element -- hot-linked valorant-api art
                    <img src={agent.portraitUrl} alt="" aria-hidden loading="lazy" className="pointer-events-none absolute -right-2 max-sm:hidden bottom-0 h-full max-w-[45%] object-contain object-bottom" />
                  )}
                  <div className="relative">
                    <p className="flex items-center gap-2 font-display text-xl font-semibold">
                      <Link href={profileHref(squadSlug, player.riotId)} className="hover:underline">{player.riotId.split("#")[0]}</Link>
                      {lobbyPosition === 1 && <Crown aria-label="Best in the lobby" className="size-4 text-amber-400" />}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {agent?.name ?? "Unknown agent"} · <span className="text-amber-400">#{lobbyPosition} of {lobby.length} in the lobby</span>
                    </p>
                    <dl className="mt-4 grid max-w-xs grid-cols-3 gap-x-6 gap-y-3">
                      <Stat label="ACS" value={formatAcs(player.acs)} />
                      <Stat label="K/D/A" value={`${player.kills}/${player.deaths}/${player.assists}`} />
                      <Stat label="ADR" value={formatOptional(player.adr)} />
                      <Stat label="HS%" value={formatHs(player.hsPercent)} />
                      <Stat label="First Bloods" value={player.firstBloods} />
                      <Stat label="Kill rounds" value={`${player.killRounds}/${match.roundsPlayed}`} />
                    </dl>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      )}
      <TeamTable squadSlug={squadSlug} team={squadTeam} label="Your team" labelColour="text-primary" tiers={tiers} agents={agents} />
      <TeamTable squadSlug={squadSlug} team={enemyTeam} label="Enemy team" labelColour="text-slate-400" tiers={tiers} agents={agents} />
      <p className="text-xs text-muted-foreground">{COLUMN_GUIDE}</p>
    </>
  )
}
