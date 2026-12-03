import type { ProfileMap } from "@/db/profile-maps"
import { formatPercent } from "@/lib/format-stat"
import { MapArt } from "./map-art"

/** Overview sidebar: the player's three most played maps with thumbnail and Win%. */
export function TopMaps({ maps }: { maps: ProfileMap[] }) {
  return (
    <section aria-label="Top maps" className="space-y-2 rounded-lg border border-border bg-muted/30 p-4">
      <h2 className="font-display text-xs font-medium uppercase tracking-wider text-muted-foreground">Top maps</h2>
      <ul className="space-y-2">
        {maps.slice(0, 3).map((map) => (
          <li key={map.mapId} className="flex items-center gap-3 text-sm tabular-nums">
            <MapArt src={map.thumbnailUrl} name={map.name} className="h-10 w-16 shrink-0 rounded-md" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{map.name}</span>
              <span className="block text-xs text-muted-foreground">{map.matches} {map.matches === 1 ? "Match" : "Matches"}</span>
            </span>
            <span><span className="sr-only">Win% </span>{formatPercent(map.winPercent)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
