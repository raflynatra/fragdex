import Link from "next/link"
import { DataTable, HiddenColumnNote, type Column } from "@/components/data-table/data-table"
import { WinPercent } from "@/components/data-table/win-percent"
import { SectionHeading } from "@/components/atoms/section-heading"

export interface PairMatchView { matchId: string; href: string; mapName: string; dateLabel: string; result: "W" | "L" | "D" }
interface PairSection { matches: number; wins: number; losses: number; latest: PairMatchView[] }
export interface PairRow { key: string; aRiotId: string; bRiotId: string; together: PairSection; headToHead: PairSection }

const hasHeadToHead = (pair: PairRow) => pair.headToHead.wins + pair.headToHead.losses > 0
const nameOf = (riotId: string) => riotId.split("#")[0]

function pairColumns(showHeadToHead: boolean): Column<PairRow>[] {
  return [
    { key: "pair", label: "Pair", priority: 1, cell: (pair) => (
      <span className="block min-w-0 leading-tight" title={`${pair.aRiotId} + ${pair.bRiotId}`}>
        <span className="block truncate font-medium">{nameOf(pair.aRiotId)}</span>
        <span className="block truncate text-muted-foreground">+ {nameOf(pair.bRiotId)}</span>
      </span>
    ) },
    { key: "together", label: "Together", priority: 1, align: "right", width: "w-16", cell: (pair) => (pair.together.matches ? pair.together.matches : "—") },
    { key: "win", label: "Win%", priority: 1, align: "right", width: "w-20", cell: (pair) => {
      const sample = pair.together.wins + pair.together.losses
      return sample ? <WinPercent percent={(pair.together.wins / sample) * 100} sample={sample} /> : <span className="text-muted-foreground">—</span>
    } },
    { key: "record", label: "W–L", priority: 2, align: "right", width: "w-16", cell: (pair) => (pair.together.matches ? `${pair.together.wins}–${pair.together.losses}` : "—") },
    ...(showHeadToHead ? [{
      key: "h2h", label: "Head-to-Head", priority: 3 as const, align: "right" as const, width: "w-36",
      cell: (pair: PairRow) => (hasHeadToHead(pair) ? <><span className="font-sans">{nameOf(pair.aRiotId)}</span> <span className="text-win">{pair.headToHead.wins}</span>–<span className="text-loss">{pair.headToHead.losses}</span></> : <span className="text-muted-foreground" title="No Head-to-Head Matches yet">—</span>),
    }] : []),
  ]
}

function MatchList({ title, section }: { title: string; section: PairSection }) {
  return (
    <div>
      <h4 className="mb-1 text-[11px] uppercase tracking-wider text-muted-foreground">{title}</h4>
      {section.latest.length === 0 ? <p className="text-sm text-muted-foreground">—</p> : (
        <ul className="text-sm">
          {section.latest.map((match) => (
            <li key={match.matchId}>
              <Link href={match.href} className="block rounded py-1 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring max-md:flex max-md:min-h-11 max-md:items-center">{match.result} · {match.mapName} · {match.dateLabel}</Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** One row per pair (sorted by the caller) on the shared table; a row expands to its latest 5 Matches. Head-to-Head is left out, with a note, until a pair has met on opposing Teams. */
export function PairList({ pairs }: { pairs: PairRow[] }) {
  const showHeadToHead = pairs.some(hasHeadToHead)
  return (
    <section aria-label="Together and Head-to-Head" className="space-y-3">
      <SectionHeading as="h2">Together &amp; Head-to-Head</SectionHeading>
      <DataTable label="Pairs" columns={pairColumns(showHeadToHead)} rows={pairs} rowKey={(pair) => pair.key} rowLabel={(pair) => `${pair.aRiotId} and ${pair.bRiotId}`} panelHeading={(pair) => `${pair.aRiotId} + ${pair.bRiotId}`} renderDetail={(pair) => (
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <MatchList title="Together · latest 5" section={pair.together} />
          {showHeadToHead && <MatchList title="Head-to-Head · latest 5" section={pair.headToHead} />}
        </div>
      )} />
      {!showHeadToHead && <HiddenColumnNote>Head-to-Head is hidden: none of these players have been on opposing Teams in this Mode and Act yet. It appears here once one Match has.</HiddenColumnNote>}
    </section>
  )
}
