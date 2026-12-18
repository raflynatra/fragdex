import Link from "next/link"
import { cn } from "cn"
import { AWARD_ROWS } from "@/components/squad/award-rows"
import { HolderIcon } from "@/components/squad/holder-icon"
import type { Award, AwardKey } from "@/db/awards"
import type { SquadRecord, SquadRecords } from "@/db/records"
import { matchHref, profileHref } from "@/lib/act-filter"
import type { SquadPrototypeData } from "./data"

export const SECTION_TITLE = "font-display text-lg font-semibold uppercase tracking-wider"

/** The five Records with display rules; Biggest Clutch is still open (Q-clutch). */
export const RECORD_DEFS: { key: keyof SquadRecords; title: string; format: (value: number) => string; detail?: "ending" | "since tracking began" }[] = [
  { key: "mostKills", title: "Most kills in a Match", format: (value) => `${value} kills` },
  { key: "highestAcs", title: "Highest ACS in a Match", format: (value) => `${Math.round(value)} ACS` },
  { key: "mostFirstBloods", title: "Most First Bloods in a Match", format: (value) => `${value} First Bloods` },
  { key: "bestDayRr", title: "Best day by net RR", format: (value) => `+${value} RR`, detail: "since tracking began" },
  { key: "longestWinStreak", title: "Longest win streak", format: (value) => `${value} wins`, detail: "ending" },
]

export function shortDate(timestampMs: number) {
  return new Date(timestampMs).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
}

export function recordsHeld(data: SquadPrototypeData) {
  return RECORD_DEFS.flatMap((definition) => {
    const record = data.records[definition.key]
    return record ? [{ definition, record }] : []
  })
}

export function PlayerLink({ data, player, className }: { data: SquadPrototypeData; player: { riotId: string; agentId: string | null }; className?: string }) {
  return (
    <Link href={profileHref(data.squadSlug, player.riotId)} className={cn("inline-flex min-w-0 items-center gap-1.5 hover:underline", className)}>
      <HolderIcon player={player} agentIcons={data.agentIcons} />
      <span className="truncate">{player.riotId}</span>
    </Link>
  )
}

export function AwardName({ awardKey, className }: { awardKey: AwardKey; className?: string }) {
  const row = AWARD_ROWS[awardKey]
  return <span className={cn("inline-flex items-center gap-1.5", className)}><row.icon aria-hidden className="size-4 shrink-0" />{row.name}</span>
}

/** "+18 on ana (233)" gap to the runner-up; `isTied` when several players share the top value. */
export function awardGap(award: Award): { isTied: boolean; text: string | null } {
  const row = AWARD_ROWS[award.key]
  if (award.value === null) return { isTied: false, text: null }
  if (award.holders.length > 1) return { isTied: true, text: null }
  if (award.chasingValue === null) return { isTied: false, text: null }
  const difference = award.value - award.chasingValue
  const shown = award.key === "climber" ? `${difference} RR` : row.format(difference)
  return { isTied: false, text: `+${shown} on ${award.chasing.map((player) => player.riotId).join(", ")} (${row.format(award.chasingValue)})` }
}

/** Link and one-line context ("Icebox · 3 Dec 2026") for a Record's Match. */
export function recordLine(data: SquadPrototypeData, record: SquadRecord, detail?: "ending" | "since tracking began") {
  const mapName = record.mapId ? (data.maps[record.mapId] ?? record.mapId) : null
  return {
    href: matchHref(data.squadSlug, record.matchId),
    context: [mapName, `${detail === "ending" ? "ending " : ""}${shortDate(record.startedAt)}`, detail === "since tracking began" ? detail : null].filter(Boolean).join(" · "),
  }
}

export function PageHeading({ data, children }: { data: SquadPrototypeData; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
      <div>
        <h1 className="font-display text-3xl font-bold uppercase tracking-wider">Squad</h1>
        <p className="text-sm text-muted-foreground">Awards: {data.actLabel}, {data.awards.rankedCount} ranked players. Records: all-time, Competitive.</p>
      </div>
      {children}
    </div>
  )
}

export function UnrankedNote({ data }: { data: SquadPrototypeData }) {
  if (data.awards.unranked.length === 0) return null
  return (
    <p className="text-sm text-muted-foreground">
      Not ranked yet: {data.awards.unranked.map((player) => `${player.riotId} (${player.matchCount}/10)`).join(", ")}.
    </p>
  )
}
