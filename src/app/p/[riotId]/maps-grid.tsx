import type { ProfileMap } from "@/db/profile-maps"
import { formatPercent, formatStat } from "@/lib/format-stat"
import { MapArt } from "./map-art"

/** Maps tab: one tile per map played, most played first, with the attack/defense Round win split. */
export function MapsGrid({ maps }: { maps: ProfileMap[] }) {
  return (
    <ul aria-label="Maps" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {maps.map((map) => (
        <li key={map.mapId} className="overflow-hidden rounded-lg border border-border bg-muted/30">
          <MapArt src={map.splashUrl} name={map.name} className="h-24 w-full" />
          <div className="space-y-2 p-3 tabular-nums">
            <div className="flex items-baseline justify-between">
              <p className="font-display text-lg font-semibold">{map.name}</p>
              <p className="text-sm"><span className="sr-only">Win% </span>{formatPercent(map.winPercent)}</p>
            </div>
            <dl className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
              <div><dt>Attack</dt><dd className="text-sm text-foreground">{formatPercent(map.attackWinPercent)}</dd></div>
              <div><dt>Defense</dt><dd className="text-sm text-foreground">{formatPercent(map.defenseWinPercent)}</dd></div>
            </dl>
            <div className="grid grid-cols-2 gap-1" role="img" aria-label={`Round win rate: attack ${formatPercent(map.attackWinPercent)}, defense ${formatPercent(map.defenseWinPercent)}`}>
              <span className="h-2 overflow-hidden rounded-full bg-muted"><span className="block h-full bg-primary" style={{ width: `${map.attackWinPercent ?? 0}%` }} /></span>
              <span className="h-2 overflow-hidden rounded-full bg-muted"><span className="block h-full bg-win" style={{ width: `${map.defenseWinPercent ?? 0}%` }} /></span>
            </div>
            <p className="text-xs text-muted-foreground">{map.matches} {map.matches === 1 ? "Match" : "Matches"} · ACS {formatStat(map.acs)}</p>
          </div>
        </li>
      ))}
    </ul>
  )
}
