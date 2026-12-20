import Link from "next/link"
import { DataTable, type Column } from "@/components/data-table/data-table"
import { WinPercent } from "@/components/data-table/win-percent"
import type { ProfileMap } from "@/db/profile-maps"
import { formatPercent, formatStat } from "@/lib/format-stat"
import { MapArt } from "./map-art"

/** Maps tab: one row per map played, most played first. Selecting a row sets `?map=` (the detail below follows it). `query` is the carried Mode/Act suffix, `riotHref` the Maps tab path. */
export function MapsTable({ maps, selectedMapId, query, riotHref }: { maps: ProfileMap[]; selectedMapId: string; query: string; riotHref: string }) {
  const columns: Column<ProfileMap>[] = [
    { key: "map", label: "Map", priority: 1, cell: (map) => {
      const params = new URLSearchParams(query.replace(/^\?/, ""))
      params.set("map", map.mapId)
      return (
        <span className="flex min-w-0 items-center gap-2.5">
          <MapArt src={map.thumbnailUrl} name="" className="h-9 w-14 shrink-0 rounded-md" />
          <Link href={`${riotHref}?${params}`} scroll={false} title={map.name} aria-current={map.mapId === selectedMapId ? "true" : undefined} className="min-w-0 truncate rounded-md font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">{map.name}</Link>
        </span>
      )
    } },
    { key: "matches", label: "Matches", priority: 1, align: "right", width: "w-16", cell: (map) => map.matches },
    { key: "win", label: "Win%", priority: 1, align: "right", width: "w-[4.5rem] sm:w-24", cell: (map) => <WinPercent percent={map.winPercent} sample={map.matches} /> },
    { key: "acs", label: "ACS", priority: 2, align: "right", cell: (map) => formatStat(map.acs) },
    { key: "atk", label: "Atk %", priority: 2, align: "right", cell: (map) => formatPercent(map.attackWinPercent) },
    { key: "def", label: "Def %", priority: 3, align: "right", cell: (map) => formatPercent(map.defenseWinPercent) },
  ]
  return (
    <div className="space-y-2">
      <DataTable label="Maps" columns={columns} rows={maps} rowKey={(map) => map.mapId} rowLabel={(map) => map.name} selectedRowKey={selectedMapId} />
      <p className="text-xs text-muted-foreground">Atk % / Def % = share of Rounds won while attacking / defending.</p>
    </div>
  )
}
