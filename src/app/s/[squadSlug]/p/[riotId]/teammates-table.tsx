import Link from "next/link"
import type { StackRow, TeammateRow } from "@/db/profile-teammates"
import { togetherWinPercent } from "@/db/profile-teammates"
import { profileHref } from "@/lib/act-filter"
import { formatPercent } from "@/lib/format-stat"
import { cn } from "@/lib/utils"
import { AgentIcon } from "@/components/atoms/agent-icon"
import { RankEmblem } from "@/components/atoms/rank-emblem"
import { winPercentTone } from "./top-maps"
import { SectionHeading } from "@/components/atoms/section-heading"

/** Teammates tab: one row per Tracked Player met (Played Together, Head-to-Head W-L) plus the player's Stacks. */
export function TeammatesTable({ squadSlug, teammates, stacks, query, iconUrls, ranks }: { squadSlug: string; teammates: TeammateRow[]; stacks: StackRow[]; query: string; iconUrls: Record<string, string | null>; ranks: Record<string, { name: string; iconUrl: string | null } | null> }) {
  return (
    <div className="space-y-4">
      <table className="w-full text-sm tabular-nums">
        <caption className="sr-only">Teammates</caption>
        <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
          <tr><th scope="col" className="py-2">Teammate</th><th scope="col">Matches together</th><th scope="col">Win%</th><th scope="col">Head-to-Head W–L</th></tr>
        </thead>
        <tbody>
          {teammates.map((row) => {
            const percent = togetherWinPercent(row)
            return (
              <tr key={row.puuid} className="border-t border-border">
                <th scope="row" className="py-2 text-left font-medium">
                  <span className="flex items-center gap-3">
                    <AgentIcon iconUrl={iconUrls[row.puuid] ?? null} name={row.riotId} size="lg" />
                    <Link href={`${profileHref(squadSlug, row.riotId)}/teammates${query}`} className="hover:underline">{row.riotId}</Link>
                    {ranks[row.puuid] && <RankEmblem iconUrl={ranks[row.puuid]!.iconUrl} name={ranks[row.puuid]!.name} size={24} />}
                  </span>
                </th>
                <td>{row.matchesTogether}</td>
                <td>
                  <span className="flex items-center gap-2">
                    <span className="h-2 w-24 overflow-hidden rounded-full bg-muted"><span className={cn("block h-full", percent !== null && percent < 50 ? "bg-loss" : "bg-win")} style={{ width: `${percent ?? 0}%` }} /></span>
                    {formatPercent(percent)}
                  </span>
                </td>
                <td>{row.headToHead.wins + row.headToHead.losses === 0 ? "—" : <><span className="text-win">{row.headToHead.wins}</span>–<span className="text-loss">{row.headToHead.losses}</span></>}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {stacks.length > 0 && (
        <section aria-label="Stacks" className="space-y-2 rounded-lg border border-border bg-muted/30 p-4">
          <SectionHeading as="h2" className="text-xs text-muted-foreground">Stacks</SectionHeading>
          <ul className="space-y-2">
            {stacks.map((stack) => (
              <li key={stack.members.map((member) => member.puuid).join("|")} className="flex items-center justify-between text-sm tabular-nums">
                <span>+ {stack.members.map((member) => member.riotId).join(" + ")}</span>
                <span>{stack.matches} {stack.matches === 1 ? "Match" : "Matches"} · {stack.record.wins}–{stack.record.losses}</span>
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
