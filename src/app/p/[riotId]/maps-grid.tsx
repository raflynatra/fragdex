import { cn } from "cn"
import type { ProfileMap } from "@/db/profile-maps"
import { formatPercent, formatStat } from "@/lib/format-stat"
import { MapArt } from "./map-art"
import { winPercentTone } from "./top-maps"

/** Maps tab: one tile per map played, most played first; name and win% over darkened art, one attack/defense Round win bar. */
export function MapsGrid({ maps }: { maps: ProfileMap[] }) {
  return (
    <ul aria-label="Maps" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {maps.map((map) => (
        <li key={map.mapId} className="relative h-36 overflow-hidden rounded-lg border border-border bg-muted/30 tabular-nums">
          <MapArt src={map.splashUrl} name="" className="absolute inset-0 h-full w-full" />
          <div className="absolute inset-0 bg-black/60" aria-hidden />
          <div className="relative flex h-full flex-col justify-between p-3">
            <div className="flex items-baseline justify-between">
              <p className="font-display text-lg font-bold uppercase tracking-wider text-white">{map.name}</p>
              <p className={cn("font-display text-2xl font-bold", winPercentTone(map.winPercent) || "text-white")}><span className="sr-only">Win% </span>{formatPercent(map.winPercent)}</p>
            </div>
            <div className="space-y-1.5">
              <div className="flex gap-1" role="img" aria-label={`Round win rate: attack ${formatPercent(map.attackWinPercent)}, defense ${formatPercent(map.defenseWinPercent)}`}>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15"><span className="block h-full bg-loss" style={{ width: `${map.attackWinPercent ?? 0}%` }} /></span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15"><span className="block h-full bg-primary" style={{ width: `${map.defenseWinPercent ?? 0}%` }} /></span>
              </div>
              <p className="flex justify-between text-xs text-white/80">
                <span>{map.matches} {map.matches === 1 ? "Match" : "Matches"} · {formatStat(map.acs)} ACS</span>
                <span>ATK {formatPercent(map.attackWinPercent)} · DEF {formatPercent(map.defenseWinPercent)}</span>
              </p>
            </div>
          </div>
        </li>
      ))}
    </ul>
  )
}
