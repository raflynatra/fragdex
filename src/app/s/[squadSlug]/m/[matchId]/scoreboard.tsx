import Link from "next/link"
import { Crown } from "lucide-react"
import { cn } from "cn"
import { AgentIcon } from "@/components/atoms/agent-icon"
import { RankEmblem } from "@/components/atoms/rank-emblem"
import type { MatchDetail, MatchDetailPlayer, MatchDetailTeam } from "@/db/match-detail"
import { profileHref } from "@/lib/act-filter"
import { formatAcs, formatKd } from "@/lib/format-stat"
import { ScrollCue } from "@/components/atoms/scroll-cue"
import { SectionHeading } from "@/components/atoms/section-heading"

export interface RankInfo { name: string | null; iconUrl: string | null }
export interface AgentInfo { name: string; iconUrl: string | null; portraitUrl: string | null }
interface Lookups { tiers: Map<number, RankInfo>; agents: Map<string, AgentInfo> }

const formatOptional = (value: number | null) => (value === null ? "—" : value.toFixed(0))
const formatHs = (hsPercent: number | null) => (hsPercent === null ? "—" : `${Math.round(hsPercent)}%`)

function PlayerName({ squadSlug, player, agentName }: { squadSlug: string; player: MatchDetailPlayer; agentName: string | null }) {
  return (
    <span className="flex flex-col">
      <span className="inline-flex items-center gap-2">
        {player.isTracked ? (
          <Link href={profileHref(squadSlug, player.riotId)} className="font-medium text-primary hover:underline">{player.riotId}</Link>
        ) : (
          <span>{player.riotId}</span>
        )}
        {player.isMatchMvp && (
          <span className="inline-flex items-center gap-1 rounded bg-amber-400/15 px-1.5 text-xs font-semibold uppercase text-amber-400">
            <Crown aria-hidden className="size-3" />Match MVP
          </span>
        )}
        {player.isTeamMvp && <span className="rounded bg-muted px-1.5 text-xs font-semibold uppercase text-muted-foreground">Team MVP</span>}
      </span>
      {agentName && <span className="text-xs text-muted-foreground">{agentName}</span>}
    </span>
  )
}

const TRACKED_BACKGROUND = "bg-[color-mix(in_srgb,var(--primary)_12%,var(--card))]"
const columns = ["ACS", "PS", "K", "D", "A", "+/-", "K/D", "ADR", "HS%", "FB", "FD", "MK"]

function TeamTable({ squadSlug, team, label, labelColour, tiers, agents }: { squadSlug: string; team: MatchDetailTeam; label: string; labelColour: string } & Lookups) {
  return (
    <section aria-label={label} className="rounded-lg border border-border bg-card py-1">
      <ScrollCue>
      <table className="w-full min-w-[44rem] border-separate border-spacing-0 text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">
            <th scope="col" className="sticky left-0 z-10 w-40 bg-card px-3 py-2 font-normal sm:w-56">
              <h2 className={cn("font-display text-sm font-semibold uppercase tracking-wider", labelColour)}>{label} · {team.roundsWon}</h2>
            </th>
            {columns.map((column) => <th key={column} scope="col" className="px-2 py-2 text-right font-normal">{column}</th>)}
          </tr>
        </thead>
        <tbody>
          {team.players.map((player) => {
            const agent = player.agentId ? agents.get(player.agentId) : undefined
            const tier = player.tierId ? tiers.get(player.tierId) : undefined
            return (
              <tr key={player.puuid} data-tracked={player.isTracked}>
                <td className={cn("sticky left-0 z-10 border-t border-border px-3 py-1.5", player.isTracked ? TRACKED_BACKGROUND : "bg-card")}>
                  <span className="flex items-center gap-3">
                    <AgentIcon iconUrl={agent?.iconUrl ?? null} name={agent?.name ?? "Unknown agent"} className="shrink-0" />
                    <PlayerName squadSlug={squadSlug} player={player} agentName={agent?.name ?? null} />
                    {tier && <RankEmblem iconUrl={tier.iconUrl} name={tier.name ?? "Rank"} size={24} />}
                  </span>
                </td>
                {[
                  formatAcs(player.acs), formatOptional(player.performanceScore), player.kills, player.deaths, player.assists,
                  `${player.plusMinus > 0 ? "+" : ""}${player.plusMinus}`, formatKd(player.kd), formatOptional(player.adr),
                  formatHs(player.hsPercent), player.firstBloods, player.firstDeaths, player.multiKills,
                ].map((cell, cellIndex) => <td key={columns[cellIndex]} className={cn("whitespace-nowrap border-t border-border px-2 py-1.5 text-right font-mono", player.isTracked && TRACKED_BACKGROUND)}>{cell}</td>)}
              </tr>
            )
          })}
        </tbody>
      </table>
      </ScrollCue>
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
                    <img src={agent.portraitUrl} alt="" aria-hidden loading="lazy" className="pointer-events-none absolute -right-2 bottom-0 h-full max-w-[45%] object-contain object-bottom" />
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
    </>
  )
}
