import Link from "next/link"
import { RankEmblem } from "@/components/atoms/rank-emblem"
import { ResultPips } from "@/components/atoms/result-pips"
import { DataTable, type Column } from "@/components/data-table/data-table"
import { WinPercent } from "@/components/data-table/win-percent"
import type { DirectoryEntry } from "@/db/directory"
import { formatRrChange, isUnderRankThreshold, RANK_PLACEMENT_MATCHES } from "@/lib/directory"
import { formatAcs, formatKd } from "@/lib/format-stat"
import { rankColour } from "@/lib/rank-colour"
import { formatAgo } from "@/lib/sync-chip"

export interface RosterRow {
  entry: DirectoryEntry
  /** The viewer's Linked Player: first row, marked "You". */
  isLinkedPlayer: boolean
  href: string
  /** The player card, else the main agent's portrait. */
  pictureUrl: string | null
  mainAgentName: string | null
  rank: { name: string; iconUrl: string | null; colour: string | null } | null
  /** e.g. "Peak · V26 · ACT VI" for a past Act. */
  rankLabelPrefix: string | null
}

/** Today's W-L badge, or "last played ..." when the player has no Match today. */
function Activity({ entry, nowMs }: { entry: DirectoryEntry; nowMs: number }) {
  if (entry.today) {
    const { wins, losses, rrChange } = entry.today
    return (
      <span className="whitespace-nowrap rounded-full bg-primary/15 px-2 py-0.5 font-mono text-xs text-primary">
        TODAY {wins}W {losses}L{rrChange !== null && ` ${formatRrChange(rrChange)}`}
      </span>
    )
  }
  return <span className="whitespace-nowrap text-xs text-muted-foreground">{entry.lastPlayedAt === null ? "no Matches yet" : `last played ${formatAgo(entry.lastPlayedAt, nowMs)}`}</span>
}

/** Home roster board: every Tracked Player on the shared table pattern (all columns from lg; Player and Rank below, the rest in the row's expander). */
export function RosterTable({ rows, nowMs }: { rows: RosterRow[]; nowMs: number }) {
  const columns: Column<RosterRow>[] = [
    {
      key: "player",
      label: "Player",
      priority: 1,
      cell: ({ entry, href, isLinkedPlayer, pictureUrl, mainAgentName }) => (
        <span className="flex min-w-0 items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {pictureUrl ? <img src={pictureUrl} alt="" className="size-9 shrink-0 rounded-full bg-muted object-cover object-top" /> : <span aria-hidden className="size-9 shrink-0 rounded-full bg-muted" />}
          <span className="min-w-0">
            <span className="block min-w-0">
              <Link href={href} title={entry.riotId} className="block truncate rounded-sm font-display text-base font-semibold outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring max-md:flex max-md:min-h-11 max-md:items-center">{entry.riotId}</Link>
            </span>
            <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
              {isLinkedPlayer && <span className="shrink-0 rounded bg-primary/15 px-1.5 py-0.5 text-[11px] font-semibold uppercase text-primary">You</span>}
              <span className="whitespace-nowrap">{mainAgentName && `${mainAgentName} · `}{entry.matchCount} Matches</span>
            </span>
          </span>
        </span>
      ),
    },
    {
      key: "rank",
      label: "Rank",
      priority: 1,
      width: "w-auto sm:w-36",
      cell: ({ entry, rank, rankLabelPrefix }) =>
        rank ? (
          <span className="flex min-w-0 flex-col items-start gap-0.5 whitespace-nowrap sm:flex-row sm:items-center sm:gap-2" title={rankLabelPrefix ? `${rankLabelPrefix} · ${rank.name}` : undefined}>
            <RankEmblem iconUrl={rank.iconUrl} name={rank.name} size={28} />
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-sm font-medium max-sm:text-xs" style={{ color: rankColour(rank.colour) }}>{rank.name}</span>
              {entry.rank && entry.rank.rr !== null && <span className="block truncate font-mono text-xs text-muted-foreground">{entry.rank.rr} RR{entry.rank.isPeak && " peak"}</span>}
            </span>
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">not ranked yet</span>
        ),
    },
    { key: "winPercent", label: "Win%", priority: 2, align: "right", width: "w-20", cell: ({ entry }) => <WinPercent percent={entry.winPercent} sample={entry.wins + entry.losses} /> },
    { key: "active", label: "Active", priority: 2, align: "right", width: "w-32", cell: ({ entry }) => <span className="font-sans"><Activity entry={entry} nowMs={nowMs} /></span> },
    {
      key: "lastTen",
      label: "Last 10",
      priority: 3,
      width: "w-28",
      cell: ({ entry }) => isUnderRankThreshold(entry.matchCount) ? <span className="font-mono text-xs text-muted-foreground">{entry.matchCount}/{RANK_PLACEMENT_MATCHES} to rank</span> : <ResultPips results={entry.lastTen} />,
    },
    { key: "acs", label: "ACS", priority: 3, align: "right", width: "w-14", cell: ({ entry }) => formatAcs(entry.acs) },
    { key: "kd", label: "K/D", priority: 3, align: "right", width: "w-14", cell: ({ entry }) => formatKd(entry.kd) },
  ]
  return (
    <DataTable
      label="Tracked Players"
      columns={columns}
      rows={rows}
      rowKey={({ entry }) => entry.puuid}
      rowLabel={({ entry }) => entry.riotId}
      panelHeading={({ entry }) => entry.riotId}
      isRowMuted={({ entry }) => isUnderRankThreshold(entry.matchCount)}
      selectedRowKey={rows.find((row) => row.isLinkedPlayer)?.entry.puuid}
    />
  )
}
