import { DataTable, HiddenColumnNote, type Column } from "@/components/data-table/data-table"
import { WinPercent } from "@/components/data-table/win-percent"
import { SectionHeading } from "@/components/atoms/section-heading"

interface PairSection { matches: number; wins: number; losses: number }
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
      cell: (pair: PairRow) => (hasHeadToHead(pair) ? <>{nameOf(pair.aRiotId)} <span className="text-win">{pair.headToHead.wins}</span>–<span className="text-loss">{pair.headToHead.losses}</span></> : <span className="text-muted-foreground" title="No Head-to-Head Matches yet">—</span>),
    }] : []),
  ]
}

/** One row per pair (sorted by the caller) on the shared table. Head-to-Head is left out, with a note, until a pair has met on opposing Teams. */
export function PairList({ pairs }: { pairs: PairRow[] }) {
  const showHeadToHead = pairs.some(hasHeadToHead)
  return (
    <section aria-label="Together and Head-to-Head" className="space-y-3">
      <SectionHeading as="h2">Together &amp; Head-to-Head</SectionHeading>
      <DataTable label="Pairs" columns={pairColumns(showHeadToHead)} rows={pairs} rowKey={(pair) => pair.key} rowLabel={(pair) => `${pair.aRiotId} and ${pair.bRiotId}`} panelHeading={(pair) => `${pair.aRiotId} + ${pair.bRiotId}`} />
      {!showHeadToHead && <HiddenColumnNote>Head-to-Head is hidden: none of these players have been on opposing Teams in this Mode and Act yet. It appears here once one Match has.</HiddenColumnNote>}
    </section>
  )
}
