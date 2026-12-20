import type { ProfileMap } from "@/db/profile-maps"
import { formatPercent } from "@/lib/format-stat"
import { cn } from "@/lib/utils"
import { MapArt } from "./map-art"
import { SectionHeading } from "@/components/atoms/section-heading"

/** Win% tint shared by the Overview sidebar lists and agent cards: green above 55, red below 45. */
export const winPercentTone = (percent: number | null) => (percent === null ? "" : percent > 55 ? "text-win" : percent < 45 ? "text-loss" : "")

/** Overview sidebar: the player's five most played maps with thumbnail, Matches and Win%. */
export function TopMaps({ maps }: { maps: ProfileMap[] }) {
  return (
    <section aria-label="Top maps" className="space-y-2 rounded-lg border border-border bg-muted/30 p-4">
      <SectionHeading as="h2" className="text-xs text-muted-foreground">Top maps</SectionHeading>
      <ul className="space-y-2">
        {maps.slice(0, 5).map((map) => (
          <li key={map.mapId} className="flex items-center gap-3 text-sm tabular-nums">
            <MapArt src={map.thumbnailUrl} name={map.name} className="h-10 w-16 shrink-0 rounded-md" />
            <span className="min-w-0 flex-1 truncate font-medium">{map.name}</span>
            <span className="text-muted-foreground"><span className="sr-only">Matches </span>{map.matches}</span>
            <span className={cn("w-12 text-right font-semibold", winPercentTone(map.winPercent))}><span className="sr-only">Win% </span>{formatPercent(map.winPercent)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
