import type { ProfileOverviewStats } from "@/db/profile-stats"
import { formatPercent, formatPerformanceScore, formatStat } from "@/lib/format-stat"
import { RANK_PLACEMENT_MATCHES } from "@/lib/directory"
import { cn } from "@/lib/utils"
import type { ProfileStandings } from "@/db/squad-standing"
import { Sparkline } from "./sparkline"

const cards: { key: keyof ProfileOverviewStats; label: string; format: (value: number | null) => string }[] = [
  { key: "acs", label: "ACS", format: (value) => formatStat(value) },
  { key: "performanceScore", label: "Performance Score", format: formatPerformanceScore },
  { key: "kd", label: "K/D", format: (value) => formatStat(value, 2) },
  { key: "adr", label: "ADR", format: (value) => formatStat(value) },
  { key: "hsPercent", label: "HS%", format: formatPercent },
  { key: "kast", label: "KAST", format: (value) => formatPercent(value) },
]

/** The six Overview stat cards (3 x 2), each with a per-Match sparkline. */
export function OverviewStatCards({ stats, standings, matchCount }: { stats: ProfileOverviewStats; standings: ProfileStandings | null; matchCount: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
      {cards.map(({ key, label, format }) => (
        <div key={key} className={cn("rounded-lg border border-border bg-muted/30 p-4", !standings && "opacity-60")}>
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</p>
          <p className="mt-1 font-display text-3xl font-semibold tabular-nums">{format(stats[key].value)}</p>
          <p className={cn("mt-1 text-xs", standings?.[key]?.isBest ? "text-primary" : "text-muted-foreground")}>
            {!standings ? `${matchCount}/${RANK_PLACEMENT_MATCHES} to rank` : standings[key]
              ? standings[key].isBest ? "Best in squad" : `#${standings[key].position} of ${standings[key].rankedCount} in squad`
              : "—"}
          </p>
          <div className="mt-2"><Sparkline points={stats[key].series} label={`${label} per Match`} /></div>
        </div>
      ))}
    </div>
  )
}
