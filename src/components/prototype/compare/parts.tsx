import Link from "next/link"
import { ChevronRight, Plus, X } from "lucide-react"
import { AgentIcon } from "@/components/atoms/agent-icon"
import { RankEmblem } from "@/components/atoms/rank-emblem"
import { duelRows, MAX_COMPARE_PLAYERS } from "@/lib/compare"
import { formatPercent } from "@/lib/format-stat"
import { cn } from "cn"
import type { CompareData, PrototypePair, PrototypePlayer } from "./load"

/** Under this many Matches a player is "thin": shown muted and never takes a lead (audit Compare 2: 16 Matches must not count like 127). */
export const MIN_SAMPLE = 30
/** Pair and Agent/Map win% under this many Matches is muted. */
export const MIN_PAIR_SAMPLE = 5

export const isThin = (player: PrototypePlayer) => (player.values.matches ?? 0) < MIN_SAMPLE

type DuelKey = (typeof duelRows)[number]["key"]
export const statGroups: { label: string; hint: string; keys: DuelKey[] }[] = [
  { label: "Record", hint: "Volume and results", keys: ["matches", "winPercent"] },
  { label: "Output", hint: "Damage and kills per round or Match", keys: ["acs", "performanceScore", "kd", "adr"] },
  { label: "Aim and survival", hint: "Accuracy and staying alive", keys: ["hsPercent", "kast"] },
  { label: "Round impact", hint: "Opening duels and clutches", keys: ["firstBloods", "firstDeaths", "clutchesWon"] },
]
export const duelRowOf = (key: DuelKey) => duelRows.find((row) => row.key === key)!

/** Indexes leading a stat: only players with a real sample compete; `matches` is volume, not quality, so it never has a leader. */
export function leadersOf(players: PrototypePlayer[], key: DuelKey): number[] {
  if (key === "matches") return []
  const row = duelRowOf(key)
  const contenders = players.flatMap((player, index) => (!isThin(player) && player.values[key] !== null ? [index] : []))
  if (contenders.length < 2) return []
  const contenderValues = contenders.map((index) => players[index].values[key]!)
  const best = row.lowerIsBetter ? Math.min(...contenderValues) : Math.max(...contenderValues)
  return contenders.filter((index) => players[index].values[key] === best)
}

/** `/prototype/compare` URL for `riotIds`, keeping every other param (variant, mode, act). */
export function playersHref(base: URLSearchParams, riotIds: string[]): string {
  const next = new URLSearchParams(base)
  next.set("players", riotIds.map((riotId) => riotId.replace("#", "-")).join(","))
  return `/prototype/compare?${next}`
}
export const removeHrefOf = (base: URLSearchParams, players: PrototypePlayer[], riotId: string) => playersHref(base, players.filter((player) => player.riotId !== riotId).map((player) => player.riotId))

export function SampleBadge({ player, className }: { player: PrototypePlayer; className?: string }) {
  const thin = isThin(player)
  return (
    <span className={cn("inline-flex items-center rounded-full px-1.5 py-0.5 text-[11px] tabular-nums", thin ? "bg-muted text-muted-foreground ring-1 ring-border" : "text-muted-foreground", className)}>
      {player.values.matches ?? 0}<span className="max-sm:hidden">&nbsp;Matches</span>{thin && <span className="ml-1 font-medium">· thin</span>}
    </span>
  )
}

export function PlayerHead({ player, base, players, size = "default" }: { player: PrototypePlayer; base: URLSearchParams; players: PrototypePlayer[]; size?: "default" | "sm" }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex min-w-0 items-center gap-1.5">
        {player.agent && <AgentIcon iconUrl={player.agent.iconUrl} name={player.agent.name} size="sm" className={size === "sm" ? "max-sm:hidden" : undefined} />}
        <span className={cn("min-w-0 truncate font-semibold", size === "sm" ? "text-sm" : "text-base")} title={player.riotId}>{player.riotId.split("#")[0]}</span>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
        {player.rank && <RankEmblem iconUrl={player.rank.iconUrl} name={player.rank.name} size={16} />}
        <SampleBadge player={player} />
        {players.length > 2 && (
          <Link href={removeHrefOf(base, players, player.riotId)} aria-label={`Remove ${player.riotId}`} className="ml-auto grid size-6 shrink-0 place-items-center rounded hover:bg-muted hover:text-foreground">
            <X aria-hidden className="size-3.5" />
          </Link>
        )}
      </div>
    </div>
  )
}

/** One "+ add" menu: native `<details>`, options are plain links. */
export function AddPlayer({ data, base, className }: { data: CompareData; base: URLSearchParams; className?: string }) {
  const chosen = data.players.map((player) => player.riotId)
  const options = data.options.filter((option) => !chosen.includes(option.riotId))
  if (chosen.length >= MAX_COMPARE_PLAYERS) return null
  return (
    <details className={cn("group relative", className)}>
      <summary className="flex min-h-9 cursor-pointer list-none items-center gap-1 rounded-md border border-dashed border-border px-3 text-sm text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <Plus aria-hidden className="size-4" /> Add player
      </summary>
      <ul className="absolute left-0 top-full z-30 mt-1 max-h-64 w-60 overflow-y-auto rounded-lg border border-border bg-popover p-1 shadow-lg">
        {options.map((option) => (
          <li key={option.riotId}>
            <Link href={playersHref(base, [...chosen, option.riotId])} className="flex min-h-9 items-center justify-between gap-2 rounded px-2 text-sm hover:bg-accent">
              <span className="truncate">{option.riotId}</span><span className="text-xs tabular-nums text-muted-foreground">{option.matchCount}</span>
            </Link>
          </li>
        ))}
      </ul>
    </details>
  )
}

export function Legend({ className }: { className?: string }) {
  return (
    <p className={cn("text-xs text-muted-foreground", className)}>
      <span className="font-medium text-primary">Teal</span> = leads the stat. Players under {MIN_SAMPLE} Matches are <span className="font-medium">thin</span>: muted and never take a lead. <span aria-hidden>↓</span> lower is better.
    </p>
  )
}

export const hasHeadToHead = (pairs: PrototypePair[]) => pairs.some((pair) => pair.h2hMatches > 0)

export function HeadToHeadNote() {
  return (
    <p className="rounded-lg border border-dashed border-border bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
      <span className="font-medium text-foreground">Head-to-Head hidden.</span> None of these players have faced each other in a counted Match yet. The column appears once any pair has.
    </p>
  )
}

/** Priority-column pairs table (#192 pattern B): P1 always, P2 from sm, P3 from lg; at lg every column shows, so no expand control. */
export function PairsTable({ pairs }: { pairs: PrototypePair[] }) {
  const showH2h = hasHeadToHead(pairs)
  const winPercent = (wins: number, losses: number) => (wins + losses ? (wins / (wins + losses)) * 100 : null)
  const columns: { key: string; label: string; priority: 1 | 2 | 3; width: string; cell: (pair: PrototypePair) => React.ReactNode }[] = [
    { key: "matches", label: "Together", priority: 1, width: "w-16", cell: (pair) => (pair.togetherMatches ? pair.togetherMatches : "—") },
    { key: "record", label: "W–L", priority: 2, width: "w-16", cell: (pair) => (pair.togetherMatches ? `${pair.togetherWins}–${pair.togetherLosses}` : "—") },
    {
      key: "win", label: "Win%", priority: 2, width: "w-20",
      cell: (pair) => {
        const percent = winPercent(pair.togetherWins, pair.togetherLosses)
        return <span className={cn(pair.togetherMatches < MIN_PAIR_SAMPLE && "text-muted-foreground")}>{formatPercent(percent)}{pair.togetherMatches > 0 && pair.togetherMatches < MIN_PAIR_SAMPLE && <span className="sr-only"> (small sample)</span>}</span>
      },
    },
    ...(showH2h ? [{ key: "h2h", label: "Head-to-Head", priority: 3 as const, width: "w-28", cell: (pair: PrototypePair) => (pair.h2hMatches ? `${pair.aRiotId.split("#")[0]} ${pair.h2hWins}–${pair.h2hLosses}` : "—") }] : []),
  ]
  const hidden = columns.filter((column) => column.priority > 1)
  const blockVisibility = { 1: "", 2: "hidden sm:block", 3: "hidden lg:block" } as const
  const hiddenOnlyBelow = { 1: "hidden", 2: "sm:hidden", 3: "lg:hidden" } as const
  return (
    <div className="space-y-2">
      <div role="table" aria-label="Together and Head-to-Head" className="rounded-lg border border-border bg-card text-sm tabular-nums">
        <div role="row" className="flex items-center gap-3 px-3 py-2.5 text-xs uppercase tracking-wide text-muted-foreground">
          <span role="columnheader" className="min-w-0 flex-1">Pair</span>
          {columns.map((column) => <span key={column.key} role="columnheader" className={cn("shrink-0 text-right", column.width, blockVisibility[column.priority])}>{column.label}</span>)}
          <span aria-hidden className="w-4 shrink-0" />
        </div>
        {pairs.map((pair) => (
          <details key={pair.key} role="row" className="group border-t border-border">
            <summary className="flex cursor-pointer list-none items-center gap-3 px-3 py-2 outline-none marker:hidden focus-visible:ring-2 focus-visible:ring-ring lg:cursor-default [&::-webkit-details-marker]:hidden">
              <span role="cell" className="min-w-0 flex-1 leading-tight">
                <span className="block truncate font-medium">{pair.aRiotId.split("#")[0]}</span>
                <span className="block truncate text-muted-foreground">+ {pair.bRiotId.split("#")[0]}</span>
              </span>
              {columns.map((column) => <span key={column.key} role="cell" className={cn("shrink-0 text-right", column.width, blockVisibility[column.priority])}>{column.cell(pair)}</span>)}
              <ChevronRight aria-hidden className={cn("size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90", hidden.every((column) => column.priority === 2) ? "sm:invisible" : "lg:invisible")} />
            </summary>
            <dl className="grid grid-cols-3 gap-x-4 gap-y-2 border-t border-dashed border-border bg-muted/20 px-3 py-2.5 lg:hidden">
              {hidden.map((column) => (
                <div key={column.key} className={hiddenOnlyBelow[column.priority]}>
                  <dt className="text-xs uppercase tracking-wide text-muted-foreground">{column.label}</dt>
                  <dd>{column.cell(pair)}</dd>
                </div>
              ))}
            </dl>
          </details>
        ))}
      </div>
      {!showH2h && <HeadToHeadNote />}
    </div>
  )
}
