import Link from "next/link"
import { cn } from "cn"
import { AgentIcon } from "@/components/atoms/agent-icon"
import { RankEmblem } from "@/components/atoms/rank-emblem"
import { formatRrChange } from "@/lib/directory"
import { formatAgo } from "@/lib/sync-chip"
import type { HomeMatch, HomePlayer } from "./home-data"

export const resultStyle = {
  W: { label: "Victory", stripe: "bg-win", text: "text-win" },
  L: { label: "Defeat", stripe: "bg-loss", text: "text-loss" },
  D: { label: "Draw", stripe: "bg-draw", text: "text-draw" },
} as const

/** Most recently active first (audit Home 6): "played today" counts say little, last played says who is around. */
export function byRecency(players: HomePlayer[]): HomePlayer[] {
  return [...players].sort((playerA, playerB) => (playerB.entry.lastPlayedAt ?? 0) - (playerA.entry.lastPlayedAt ?? 0))
}

export function PageTitle({ squadName, count, playedToday, mode, window }: { squadName: string; count: number; playedToday: number; mode: string; window: string }) {
  return (
    <div className="mb-5">
      <h1 className="font-display text-4xl font-bold uppercase tracking-wide">{squadName}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{count} Tracked Players · {mode} · {window}{playedToday > 0 && <> · <span className="text-primary">{playedToday} played today</span></>}</p>
    </div>
  )
}

/** Last played / today chip: the useful activity signal. */
export function Activity({ player, nowMs }: { player: HomePlayer; nowMs: number }) {
  const { today, lastPlayedAt } = player.entry
  if (today) return <span className="whitespace-nowrap rounded-full bg-primary/15 px-2 py-0.5 font-mono text-xs text-primary">TODAY {today.wins}W {today.losses}L{today.rrChange !== null && ` ${formatRrChange(today.rrChange)}`}</span>
  return <span className="whitespace-nowrap text-xs text-muted-foreground">{lastPlayedAt === null ? "no Matches yet" : formatAgo(lastPlayedAt, nowMs)}</span>
}

export function Rank({ player, size = 28 }: { player: HomePlayer; size?: number }) {
  if (!player.rank) return <span className="text-xs text-muted-foreground">unranked</span>
  return (
    <span className="flex min-w-0 items-center gap-2">
      <RankEmblem iconUrl={player.rank.iconUrl} name={player.rank.name} size={size} />
      <span className="min-w-0 leading-tight">
        <span className="block truncate text-sm font-medium">{player.rank.name}</span>
        {player.entry.rank?.rr != null && <span className="block font-mono text-xs text-muted-foreground">{player.entry.rank.rr} RR{player.entry.rank.isPeak && " peak"}</span>}
      </span>
    </span>
  )
}

export function AgentBadge({ player, className }: { player: HomePlayer; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  if (player.agent?.portraitUrl) return <img src={player.agent.portraitUrl} alt="" className={cn("size-9 shrink-0 rounded-full bg-muted object-cover object-top", className)} />
  return <span aria-hidden className={cn("size-9 shrink-0 rounded-full bg-muted", className)} />
}

export function PlayerLink({ player, className }: { player: HomePlayer; className?: string }) {
  return (
    <Link href={player.href} className={cn("truncate rounded-sm font-display font-semibold outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring", className)}>
      {player.entry.riotId}
    </Link>
  )
}

export const YouBadge = () => <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[11px] font-semibold uppercase text-primary">You</span>

/** Overlapping agent icons of the Tracked Players in a Match: shows who played at a glance (audit Home 4). */
export function Roster({ match, size = "default" }: { match: HomeMatch; size?: "default" | "sm" | "lg" }) {
  return (
    <span className="flex -space-x-2">
      {match.agents.map((agent) => <AgentIcon key={agent.puuid} iconUrl={agent.iconUrl} name={`${agent.riotId}: ${agent.name}`} size={size} className="ring-2 ring-card" />)}
    </span>
  )
}

export function MapArt({ match, className }: { match: HomeMatch; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  if (match.map?.imageUrl) return <img src={match.map.imageUrl} alt="" className={cn("object-cover", className)} />
  return <span aria-hidden className={cn("bg-muted", className)} />
}
