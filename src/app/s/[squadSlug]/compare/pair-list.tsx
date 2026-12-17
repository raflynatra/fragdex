import { ChevronDown } from "lucide-react"
import Link from "next/link"
import { formatPercent } from "@/lib/format-stat"

export interface PairMatchView { matchId: string; href: string; mapName: string; dateLabel: string; result: "W" | "L" | "D" }
interface PairSection { matches: number; wins: number; losses: number; latest: PairMatchView[] }
export interface PairRow { key: string; aRiotId: string; bRiotId: string; together: PairSection; headToHead: PairSection }

const winPercentOf = (section: PairSection) => (section.wins + section.losses ? (section.wins / (section.wins + section.losses)) * 100 : null)

function MatchList({ title, section }: { title: string; section: PairSection }) {
  return (
    <div>
      <h4 className="mb-1 text-xs uppercase tracking-wide text-muted-foreground">{title}</h4>
      {section.latest.length === 0 ? <p className="text-sm text-muted-foreground">—</p> : (
        <ul className="space-y-1 text-sm">
          {section.latest.map((match) => (
            <li key={match.matchId}>
              <Link href={match.href} className="hover:underline">{match.result} · {match.mapName} · {match.dateLabel}</Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** One row per pair (sorted by the caller); click a row to expand its latest Matches. */
export function PairList({ pairs }: { pairs: PairRow[] }) {
  return (
    <section aria-label="Together and Head-to-Head" className="rounded-lg border border-border">
      <div className="grid grid-cols-[1fr_1fr_1fr] gap-3 border-b border-border p-3 text-xs uppercase tracking-wide text-muted-foreground">
        <span>Pair</span><span>Together</span><span>Head-to-Head</span>
      </div>
      {pairs.map((pair) => {
        const togetherWinPercent = winPercentOf(pair.together)
        return (
          <details key={pair.key} className="group border-b border-border last:border-0">
            <summary className="grid cursor-pointer grid-cols-[1fr_1fr_1fr] items-center gap-3 p-3 text-sm">
              <span className="flex items-center gap-1.5 font-display font-semibold">
                <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
                {pair.aRiotId} + {pair.bRiotId}
              </span>
              <span>
                {pair.together.matches ? `${pair.together.matches} Matches · ${pair.together.wins}–${pair.together.losses} · ${formatPercent(togetherWinPercent)}` : "—"}
                {togetherWinPercent !== null && (
                  <span className="mt-1 block h-1.5 rounded-full bg-loss" role="presentation"><span className="block h-full rounded-full bg-win" style={{ width: `${togetherWinPercent}%` }} /></span>
                )}
              </span>
              <span>{pair.headToHead.matches ? `${pair.aRiotId} ${pair.headToHead.wins}–${pair.headToHead.losses}` : "—"}</span>
            </summary>
            <div className="grid gap-4 p-3 pt-0 sm:grid-cols-2">
              <MatchList title="Together · latest 5" section={pair.together} />
              <MatchList title="Head-to-Head · latest 5" section={pair.headToHead} />
            </div>
          </details>
        )
      })}
    </section>
  )
}
