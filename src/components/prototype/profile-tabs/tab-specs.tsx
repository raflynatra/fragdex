import Link from "next/link"
import { Crown } from "lucide-react"
import { cn } from "cn"
import { AgentIcon } from "@/components/atoms/agent-icon"
import { togetherWinPercent, type StackRow } from "@/db/profile-teammates"
import { matchHref } from "@/lib/act-filter"
import { currentTimeMs, startOfLocalDay } from "@/lib/directory"
import { formatKd, formatPercent, formatStat } from "@/lib/format-stat"
import { groupMatchesByDay } from "@/lib/profile-matches"
import type { ProfileTabsData, MatchRowView } from "./data"
import type { Column, RowGroup } from "./table"

export const TABS = ["matches", "agents", "maps", "weapons", "teammates"] as const
export type Tab = (typeof TABS)[number]
/** Win% below this many Matches is shown muted with an "n<5" marker (audit Agents 1 / Cross-cutting: colour ignores sample size). */
const LOW_SAMPLE = 5
const PAGE_SIZE = 20
export const MIN_OPTIONS = [{ value: "1", label: "All" }, { value: "3", label: "3+" }, { value: "5", label: "5+" }]
export const MIN_KILL_OPTIONS = [{ value: "1", label: "All" }, { value: "5", label: "5+" }, { value: "20", label: "20+" }]

export interface TabSpec<Row> {
  columns: Column<Row>[]
  rows: Row[]
  rowKey: (row: Row) => string
  groupOf?: (row: Row) => RowGroup
  /** Rows before the filters / before the page slice. */
  total: number
  /** Matches tab only. */
  paging?: { page: number; pageCount: number; from: number; to: number }
  notes: string[]
  /** Extra table under the main one (Teammates: Stacks). */
  stacks?: StackRow[]
}

export interface TabQuery { squadSlug: string; result: string; mapId: string; agentId: string; min: number; page: number; h2h: "hide" | "muted" }

const winTone = (percent: number | null) => (percent === null ? "" : percent > 55 ? "text-win" : percent < 45 ? "text-loss" : "")

function WinPercent({ percent, sample }: { percent: number | null; sample: number }) {
  const isLow = sample < LOW_SAMPLE
  return (
    <span className={cn(isLow ? "text-muted-foreground" : cn("font-semibold", winTone(percent)))}>
      {formatPercent(percent)}
      {isLow && <span title={`Only ${sample} ${sample === 1 ? "Match" : "Matches"}: too few to colour`} className="ml-1 text-[10px]">n&lt;{LOW_SAMPLE}</span>}
    </span>
  )
}

function CountBar({ count, percent, label }: { count: number; percent: number; label: string }) {
  return (
    <span className="flex items-center justify-end gap-2 sm:justify-start">
      <span className="min-w-6 text-right">{count}</span>
      <span className="h-2 w-12 overflow-hidden rounded-full bg-muted ring-1 ring-inset ring-border sm:w-16" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)}>
        <span className="block h-full bg-primary" style={{ width: `${Math.max(percent, 4)}%` }} />
      </span>
    </span>
  )
}

const resultStyle = { W: { label: "Victory", text: "text-win" }, L: { label: "Defeat", text: "text-loss" }, D: { label: "Draw", text: "text-draw" } } as const
const signed = (value: number) => (value > 0 ? "text-win" : value < 0 ? "text-loss" : "text-muted-foreground")
const formatRr = (rrChange: number) => `${rrChange > 0 ? "+" : ""}${rrChange} RR`
const dayFormat = new Intl.DateTimeFormat("en", { weekday: "short", day: "numeric", month: "short" })

function dayLabel(dayStart: number): string {
  const todayStart = startOfLocalDay(currentTimeMs())
  const yesterday = new Date(todayStart)
  yesterday.setDate(yesterday.getDate() - 1)
  return dayStart === todayStart ? "Today" : dayStart === yesterday.getTime() ? "Yesterday" : dayFormat.format(dayStart)
}

function matchesSpec(data: ProfileTabsData, query: TabQuery): TabSpec<MatchRowView> {
  const filtered = data.matches.filter((match) => (!query.result || match.result === query.result) && (!query.mapId || match.mapId === query.mapId) && (!query.agentId || match.agentId === query.agentId))
  const days = new Map(groupMatchesByDay(filtered).map((day) => [day.dayStart, day]))
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const page = Math.min(query.page, pageCount)
  const rows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  return {
    total: data.matches.length, rows, rowKey: (match) => match.matchId,
    paging: { page, pageCount, from: filtered.length ? (page - 1) * PAGE_SIZE + 1 : 0, to: (page - 1) * PAGE_SIZE + rows.length },
    notes: [],
    groupOf: (match) => {
      const dayStart = startOfLocalDay(match.startedAt)
      const day = days.get(dayStart)!
      return {
        key: String(dayStart), label: dayLabel(dayStart),
        summary: (
          <span className="flex flex-wrap items-baseline gap-x-3 font-mono text-xs sm:text-sm">
            <span><span className="text-win">{day.wins}W</span> <span className="text-loss">{day.losses}L</span></span>
            {day.avgAcs !== null && <span className="text-muted-foreground">{Math.round(day.avgAcs)} avg ACS</span>}
            {day.netRr !== null && <span className={signed(day.netRr)}>{formatRr(day.netRr)}</span>}
          </span>
        ),
      }
    },
    columns: [
      {
        key: "match", label: "Match", priority: 1, cell: (match) => (
          <span className="flex min-w-0 items-center gap-2.5">
            <AgentIcon iconUrl={match.agentIconUrl} name={match.agentName} />
            <span className="min-w-0">
              <span className="flex items-center gap-2">
                <Link href={matchHref(query.squadSlug, match.matchId)} className={cn("font-display font-semibold uppercase hover:underline", resultStyle[match.result].text)}>{resultStyle[match.result].label}</Link>
                {match.isMvp && <span className="inline-flex items-center gap-0.5 rounded border border-amber-500/40 bg-amber-500/10 px-1 text-[10px] font-semibold uppercase text-amber-400"><Crown aria-hidden className="size-3" />MVP</span>}
              </span>
              <span className="block truncate text-xs text-muted-foreground">{match.mapName} · <span className="font-mono">{match.roundsWon}:{match.roundsLost}</span></span>
            </span>
          </span>
        ),
      },
      { key: "kda", label: "K / D / A", priority: 1, width: "w-24", cell: (match) => <span className="font-mono">{match.kills} / <span className="text-loss">{match.deaths}</span> / {match.assists}</span> },
      { key: "acs", label: "ACS", priority: 2, align: "right", cell: (match) => formatStat(match.acs) },
      {
        key: "rr", label: "RR", priority: 2, align: "right", cell: (match) => match.rrChange === null ? <span className="text-muted-foreground" title="RR not tracked before tracking began">—</span> : <span className={cn("font-mono", signed(match.rrChange))}>{formatRr(match.rrChange)}</span>,
      },
      { key: "kd", label: "K/D", priority: 3, align: "right", cell: (match) => formatKd(match.deaths > 0 ? match.kills / match.deaths : match.kills) },
      { key: "adr", label: "ADR", priority: 3, align: "right", cell: (match) => formatStat(match.adr) },
      { key: "hs", label: "HS%", priority: 3, align: "right", cell: (match) => (match.hsPercent === null ? "–" : `${Math.round(match.hsPercent)}%`) },
    ],
  }
}

function agentsSpec(data: ProfileTabsData, query: TabQuery): TabSpec<ProfileTabsData["agents"][number]> {
  const rows = data.agents.filter((agent) => agent.matches >= query.min)
  return {
    total: data.agents.length, rows, rowKey: (agent) => agent.agentId, notes: [`Win% is muted below ${LOW_SAMPLE} Matches (marked n<${LOW_SAMPLE}).`],
    columns: [
      { key: "agent", label: "Agent", priority: 1, cell: (agent) => (
        <span className="flex items-center gap-2.5"><AgentIcon iconUrl={agent.iconUrl} name={agent.name} /><span><span className="block font-medium">{agent.name}</span>{agent.role && <span className="block text-xs text-muted-foreground">{agent.role}</span>}</span></span>
      ) },
      { key: "matches", label: "Matches", priority: 1, width: "w-24", cell: (agent) => <CountBar count={agent.matches} percent={agent.share} label="Share of Matches" /> },
      { key: "win", label: "Win%", priority: 1, align: "right", width: "w-24", cell: (agent) => <WinPercent percent={agent.winPercent} sample={agent.matches} /> },
      { key: "kd", label: "K/D", priority: 2, align: "right", cell: (agent) => formatStat(agent.kd, 2) },
      { key: "acs", label: "ACS", priority: 2, align: "right", cell: (agent) => formatStat(agent.acs) },
      { key: "adr", label: "ADR", priority: 3, align: "right", cell: (agent) => formatStat(agent.adr) },
      { key: "hs", label: "HS%", priority: 3, align: "right", cell: (agent) => formatPercent(agent.hsPercent) },
    ],
  }
}

function mapsSpec(data: ProfileTabsData, query: TabQuery): TabSpec<ProfileTabsData["maps"][number]> {
  const rows = data.maps.filter((map) => map.matches >= query.min)
  return {
    total: data.maps.length, rows, rowKey: (map) => map.mapId, notes: ["Atk / Def = share of Rounds won while attacking / defending."],
    columns: [
      { key: "map", label: "Map", priority: 1, cell: (map) => (
        <span className="flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element -- hot-linked valorant-api art */}
          {map.thumbnailUrl ? <img src={map.thumbnailUrl} alt="" className="h-9 w-14 rounded-md object-cover" /> : <span aria-hidden className="h-9 w-14 rounded-md bg-muted" />}
          <span className="font-medium">{map.name}</span>
        </span>
      ) },
      { key: "matches", label: "Matches", priority: 1, align: "right", cell: (map) => map.matches },
      { key: "win", label: "Win%", priority: 1, align: "right", width: "w-24", cell: (map) => <WinPercent percent={map.winPercent} sample={map.matches} /> },
      { key: "acs", label: "ACS", priority: 2, align: "right", cell: (map) => formatStat(map.acs) },
      { key: "atk", label: "Atk %", priority: 2, align: "right", cell: (map) => formatPercent(map.attackWinPercent) },
      { key: "def", label: "Def %", priority: 3, align: "right", cell: (map) => formatPercent(map.defenseWinPercent) },
    ],
  }
}

function weaponsSpec(data: ProfileTabsData, query: TabQuery): TabSpec<ProfileTabsData["weapons"][number]> {
  const rows = data.weapons.filter((weapon) => weapon.kills >= query.min)
  const hasUnknown = rows.some((weapon) => /unknown/i.test(weapon.name))
  return {
    total: data.weapons.length, rows, rowKey: (weapon) => weapon.weaponId,
    notes: [
      "K/D is kills with the weapon over deaths to it; muted below 10 combined.",
      ...(hasUnknown ? ["\"Unknown weapon\": kills whose weapon the Match data did not name."] : []),
    ],
    columns: [
      { key: "weapon", label: "Weapon", priority: 1, cell: (weapon) => (
        <span className="flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element -- hot-linked valorant-api art; fixed box so every icon has the same footprint */}
          <span className="flex h-8 w-14 shrink-0 items-center justify-center rounded bg-muted/50 p-1">{weapon.artUrl && <img src={weapon.artUrl} alt="" className="max-h-full max-w-full object-contain" />}</span>
          <span><span className="block font-medium">{weapon.name}</span>{weapon.category && <span className="block text-xs text-muted-foreground">{weapon.category.replace("EEquippableCategory::", "")}</span>}</span>
        </span>
      ) },
      { key: "kills", label: "Kills · share", priority: 1, width: "w-36", cell: (weapon) => (
        <span className="flex items-center justify-end gap-2 sm:justify-start"><span className="min-w-6 text-right">{weapon.kills}</span><span className="text-xs text-muted-foreground">{formatPercent(weapon.share)}</span><span className="hidden h-2 w-10 overflow-hidden rounded-full bg-muted ring-1 ring-inset ring-border sm:block"><span className="block h-full bg-primary" style={{ width: `${Math.max(weapon.share, 4)}%` }} /></span></span>
      ) },
      { key: "kd", label: "K/D", priority: 2, align: "right", cell: (weapon) => <span className={weapon.kills + weapon.deaths < 10 ? "text-muted-foreground" : ""}>{formatKd(weapon.kd)}</span> },
      { key: "longest", label: "Longest", priority: 3, align: "right", cell: (weapon) => (weapon.longestKillM === null ? "–" : `${weapon.longestKillM.toFixed(1)} m`) },
    ],
  }
}

function teammatesSpec(data: ProfileTabsData, query: TabQuery): TabSpec<ProfileTabsData["teammates"][number]> {
  const rows = data.teammates.filter((row) => row.matchesTogether >= query.min)
  const hasHeadToHead = data.teammates.some((row) => row.headToHead.wins + row.headToHead.losses > 0)
  const headToHeadColumn: Column<(typeof rows)[number]> = {
    key: "h2h", label: "Head-to-Head", priority: hasHeadToHead ? 2 : 3, align: "right", width: "w-24",
    cell: (row) => (row.headToHead.wins + row.headToHead.losses === 0 ? <span className="text-muted-foreground/60" title="No Head-to-Head Matches yet">—</span> : <><span className="text-win">{row.headToHead.wins}</span>–<span className="text-loss">{row.headToHead.losses}</span></>),
  }
  return {
    total: data.teammates.length, rows, rowKey: (row) => row.puuid, stacks: data.stacks,
    notes: hasHeadToHead || query.h2h === "muted" ? [] : ["Head-to-Head is hidden: no two Tracked Players have been on opposing Teams in this Mode and Act yet. It appears here once one Match has."],
    columns: [
      { key: "teammate", label: "Teammate", priority: 1, cell: (row) => <span className="flex items-center gap-2.5"><AgentIcon iconUrl={row.iconUrl} name={row.riotId} /><span className="font-medium">{row.riotId}</span></span> },
      { key: "together", label: "Together", priority: 1, align: "right", cell: (row) => row.matchesTogether },
      { key: "win", label: "Win% together", priority: 1, align: "right", width: "w-32", cell: (row) => {
        const percent = togetherWinPercent(row)
        return (
          <span className="flex items-center justify-end gap-2">
            <span className="hidden h-2 w-12 overflow-hidden rounded-full bg-muted ring-1 ring-inset ring-border sm:block"><span className={cn("block h-full", percent !== null && percent < 50 ? "bg-loss" : "bg-win")} style={{ width: `${percent ?? 0}%` }} /></span>
            <WinPercent percent={percent} sample={row.together.wins + row.together.losses} />
          </span>
        )
      } },
      ...(hasHeadToHead || query.h2h === "muted" ? [headToHeadColumn] : []),
    ],
  }
}

export const stackColumns: Column<StackRow>[] = [
  { key: "members", label: "Stack", priority: 1, cell: (stack) => <span className="font-medium">{stack.members.map((member) => member.riotId).join(" + ")}</span> },
  { key: "matches", label: "Matches", priority: 1, align: "right", cell: (stack) => stack.matches },
  { key: "win", label: "Win%", priority: 1, align: "right", width: "w-24", cell: (stack) => {
    const decided = stack.record.wins + stack.record.losses
    return <WinPercent percent={decided ? (stack.record.wins / decided) * 100 : null} sample={decided} />
  } },
  { key: "record", label: "W–L", priority: 2, align: "right", cell: (stack) => <><span className="text-win">{stack.record.wins}</span>–<span className="text-loss">{stack.record.losses}</span></> },
]

export function buildTabSpec(tab: Tab, data: ProfileTabsData, query: TabQuery) {
  return { matches: matchesSpec, agents: agentsSpec, maps: mapsSpec, weapons: weaponsSpec, teammates: teammatesSpec }[tab](data, query) as unknown as TabSpec<unknown>
}
