import Link from "next/link"
import { cn } from "cn"
import type { ProfileMap } from "@/db/profile-maps"
import { formatPercent, formatStat } from "@/lib/format-stat"
import { MapArt } from "./map-art"
import { winPercentTone } from "./top-maps"

interface MapsGridProps {
  maps: ProfileMap[]
  selectedMapId: string
  /** Carried Mode/Act query string ("" or "?mode=..."). */
  query: string
  /** The Maps tab path; tiles link to it with `?map=`. */
  riotHref: string
}

/** Maps tab picker: one tile per map played, most played first; name and win% over darkened art, one attack/defense Round win bar. Selecting a tile sets `?map=`. */
export function MapsGrid({ maps, selectedMapId, query, riotHref }: MapsGridProps) {
  return (
    <ul aria-label="Maps" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {maps.map((map) => {
        const isSelected = map.mapId === selectedMapId
        const params = new URLSearchParams(query.replace(/^\?/, ""))
        params.set("map", map.mapId)
        return (
          <li key={map.mapId} className={cn("relative h-24 overflow-hidden rounded-lg border bg-muted/30 tabular-nums sm:h-36", isSelected ? "border-primary ring-2 ring-primary" : "border-border hover:border-primary/50")}>
            <MapArt src={map.splashUrl} name="" className="absolute inset-0 h-full w-full" />
            <div className="absolute inset-0 bg-black/60" aria-hidden />
            <Link href={`${riotHref}?${params}`} scroll={false} aria-current={isSelected ? "true" : undefined} className="absolute inset-0 z-10 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className="sr-only">{map.name}</span>
            </Link>
            <div className="relative flex h-full flex-col justify-between p-3">
              <div className="flex items-baseline justify-between gap-2">
                <p className="font-display text-base font-bold uppercase tracking-wider text-white sm:text-lg">{map.name}</p>
                <p className={cn("font-display text-xl font-bold sm:text-2xl", winPercentTone(map.winPercent) || "text-white")}><span className="sr-only">Win% </span>{formatPercent(map.winPercent)}</p>
              </div>
              <div className="space-y-1.5">
                <div className="flex gap-1" role="img" aria-label={`Round win rate: attack ${formatPercent(map.attackWinPercent)}, defense ${formatPercent(map.defenseWinPercent)}`}>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15"><span className="block h-full bg-loss" style={{ width: `${map.attackWinPercent ?? 0}%` }} /></span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15"><span className="block h-full bg-primary" style={{ width: `${map.defenseWinPercent ?? 0}%` }} /></span>
                </div>
                <p className="flex justify-between text-xs text-white/80">
                  <span>{map.matches} {map.matches === 1 ? "Match" : "Matches"} · {formatStat(map.acs)} ACS</span>
                  <span className="hidden sm:inline">ATK {formatPercent(map.attackWinPercent)} · DEF {formatPercent(map.defenseWinPercent)}</span>
                </p>
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
