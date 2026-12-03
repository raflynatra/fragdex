import Link from "next/link"
import type { StackRow, TeammateRow } from "@/db/profile-teammates"
import { togetherWinPercent } from "@/db/profile-teammates"
import { profileHref } from "@/lib/act-filter"
import { formatPercent } from "@/lib/format-stat"

/** Teammates tab: one row per Tracked Player met (Played Together, Head-to-Head W-L) plus the player's Stacks. */
export function TeammatesTable({ teammates, stacks, query }: { teammates: TeammateRow[]; stacks: StackRow[]; query: string }) {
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
                <th scope="row" className="py-2 text-left font-medium"><Link href={`${profileHref(row.riotId)}/teammates${query}`} className="hover:underline">{row.riotId}</Link></th>
                <td>{row.matchesTogether}</td>
                <td>
                  <span className="flex items-center gap-2">
                    <span className="h-2 w-24 overflow-hidden rounded-full bg-muted"><span className="block h-full bg-win" style={{ width: `${percent ?? 0}%` }} /></span>
                    {formatPercent(percent)}
                  </span>
                </td>
                <td>{row.headToHead.wins + row.headToHead.losses === 0 ? "—" : `${row.headToHead.wins}–${row.headToHead.losses}`}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {stacks.length > 0 && (
        <section aria-label="Stacks" className="space-y-2 rounded-lg border border-border bg-muted/30 p-4">
          <h2 className="font-display text-xs font-medium uppercase tracking-wider text-muted-foreground">Stacks</h2>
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

/** Overview sidebar: the three Tracked Players this player Played Together with most. */
export function PlaysWith({ teammates }: { teammates: TeammateRow[] }) {
  const together = teammates.filter((row) => row.matchesTogether > 0).slice(0, 3)
  if (!together.length) return null
  return (
    <section aria-label="Plays with" className="space-y-2 rounded-lg border border-border bg-muted/30 p-4">
      <h2 className="font-display text-xs font-medium uppercase tracking-wider text-muted-foreground">Plays with</h2>
      <ul className="space-y-2">
        {together.map((row) => (
          <li key={row.puuid} className="flex justify-between text-sm tabular-nums">
            <span className="truncate font-medium">{row.riotId}</span>
            <span>{row.matchesTogether} {row.matchesTogether === 1 ? "Match" : "Matches"}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
