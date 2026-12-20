import Link from "next/link"
import type { StackRow, TeammateRow } from "@/db/profile-teammates"
import { togetherWinPercent } from "@/db/profile-teammates"
import { profileHref } from "@/lib/act-filter"
import { formatPercent } from "@/lib/format-stat"
import { cn } from "@/lib/utils"
import { AgentIcon } from "@/components/atoms/agent-icon"
import { RankEmblem } from "@/components/atoms/rank-emblem"
import { DataTable, HiddenColumnNote, type Column } from "@/components/data-table/data-table"
import { LOW_SAMPLE, WinPercent } from "@/components/data-table/win-percent"
import { winPercentTone } from "./top-maps"
import { SectionHeading } from "@/components/atoms/section-heading"

type Teammates = { squadSlug: string; query: string; iconUrls: Record<string, string | null>; ranks: Record<string, { name: string; iconUrl: string | null } | null> }

const hasHeadToHeadMatches = (row: TeammateRow) => row.headToHead.wins + row.headToHead.losses > 0

function teammateColumns({ squadSlug, query, iconUrls, ranks }: Teammates, showHeadToHead: boolean): Column<TeammateRow>[] {
  return [
    { key: "teammate", label: "Teammate", priority: 1, cell: (row) => (
      <span className="flex min-w-0 items-center gap-2.5">
        <AgentIcon iconUrl={iconUrls[row.puuid] ?? null} name={row.riotId} />
        <Link href={`${profileHref(squadSlug, row.riotId)}/teammates${query}`} title={row.riotId} className="min-w-0 truncate font-medium hover:underline">{row.riotId}</Link>
        {ranks[row.puuid] && <RankEmblem iconUrl={ranks[row.puuid]!.iconUrl} name={ranks[row.puuid]!.name} size={24} />}
      </span>
    ) },
    { key: "together", label: "Together", priority: 1, align: "right", width: "w-16", cell: (row) => row.matchesTogether },
    { key: "win", label: "Win% together", priority: 1, align: "right", width: "w-28 whitespace-nowrap sm:w-36", cell: (row) => {
      const percent = togetherWinPercent(row)
      const sample = row.together.wins + row.together.losses
      return (
        <span className="flex items-center justify-end gap-2">
          <span className="h-2 w-12 overflow-hidden rounded-full bg-muted max-sm:hidden"><span className={cn("block h-full", sample < LOW_SAMPLE ? "bg-muted-foreground" : percent !== null && percent < 50 ? "bg-loss" : "bg-win")} style={{ width: `${percent ?? 0}%` }} /></span>
          <WinPercent percent={percent} sample={sample} />
        </span>
      )
    } },
    ...(showHeadToHead ? [{
      key: "h2h", label: "Head-to-Head", priority: 2 as const, align: "right" as const, width: "w-28",
      cell: (row: TeammateRow) => (hasHeadToHeadMatches(row) ? <><span className="text-win">{row.headToHead.wins}</span>–<span className="text-loss">{row.headToHead.losses}</span></> : <span className="text-muted-foreground" title="No Head-to-Head Matches yet">—</span>),
    }] : []),
  ]
}

/** Teammates tab: one row per Tracked Player met (Played Together, Head-to-Head W-L) plus the player's Stacks. Head-to-Head is left out, with a note, until a Match has it. */
export function TeammatesTable({ teammates, stacks, ...context }: Teammates & { teammates: TeammateRow[]; stacks: StackRow[] }) {
  const showHeadToHead = teammates.some(hasHeadToHeadMatches)
  return (
    <div className="space-y-4">
      <DataTable label="Teammates" columns={teammateColumns(context, showHeadToHead)} rows={teammates} rowKey={(row) => row.puuid} rowLabel={(row) => row.riotId} />
      {!showHeadToHead && <HiddenColumnNote>Head-to-Head is hidden: no two Tracked Players have been on opposing Teams in this Mode and Act yet. It appears here once one Match has.</HiddenColumnNote>}
      {stacks.length > 0 && (
        <section aria-label="Stacks" className="space-y-2 rounded-lg border border-border bg-muted/30 p-4">
          <SectionHeading as="h2" className="text-xs text-muted-foreground">Stacks</SectionHeading>
          <ul className="space-y-2">
            {stacks.map((stack) => (
              <li key={stack.members.map((member) => member.puuid).join("|")} className="flex items-center justify-between gap-3 text-sm tabular-nums">
                <span className="min-w-0 truncate">+ {stack.members.map((member) => member.riotId).join(" + ")}</span>
                <span className="shrink-0">{stack.matches} {stack.matches === 1 ? "Match" : "Matches"} · {stack.record.wins}–{stack.record.losses}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

/** Overview sidebar: the five Tracked Players this player Played Together with most, with avatar and together Win%. */
export function PlaysWith({ teammates, iconUrls }: { teammates: TeammateRow[]; iconUrls: Record<string, string | null> }) {
  const together = teammates.filter((row) => row.matchesTogether > 0).slice(0, 5)
  if (!together.length) return null
  return (
    <section aria-label="Plays with" className="space-y-2 rounded-lg border border-border bg-muted/30 p-4">
      <SectionHeading as="h2" className="text-xs text-muted-foreground">Plays with</SectionHeading>
      <ul className="space-y-2">
        {together.map((row) => {
          const percent = togetherWinPercent(row)
          return (
            <li key={row.puuid} className="flex items-center gap-3 text-sm tabular-nums">
              <AgentIcon iconUrl={iconUrls[row.puuid] ?? null} name={row.riotId} />
              <span className="min-w-0 flex-1 truncate font-medium">{row.riotId}</span>
              <span className="text-muted-foreground"><span className="sr-only">Matches </span>{row.matchesTogether}</span>
              <span className={cn("w-12 text-right font-semibold", winPercentTone(percent))}><span className="sr-only">Win% </span>{formatPercent(percent)}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
