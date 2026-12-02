import type { ProfileOverviewStats } from "@/db/profile-stats"
import { formatPercent, formatPerformanceScore, formatStat } from "@/lib/format-stat"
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
export function OverviewStatCards({ stats }: { stats: ProfileOverviewStats }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
      {cards.map(({ key, label, format }) => (
        <div key={key} className="rounded-lg border border-border bg-muted/30 p-4">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
          <p className="mt-1 font-display text-3xl font-semibold tabular-nums">{format(stats[key].value)}</p>
          <div className="mt-2"><Sparkline points={stats[key].series} label={`${label} per Match`} /></div>
        </div>
      ))}
    </div>
  )
}
