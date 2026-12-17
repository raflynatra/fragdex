import Link from "next/link"
import { HolderIcon, type AgentIcons } from "@/components/squad/holder-icon"
import type { SquadRecord } from "@/db/records"

/** One Record: title, value, holder and context, the whole card linking to its Match. */
export function RecordCard({ title, value, note, record, mapName, mapImageUrl, href, agentIcons }: {
  title: string
  value: string
  note?: string
  record: SquadRecord
  mapName: string | null
  mapImageUrl: string | null
  href: string
  agentIcons: AgentIcons
}) {
  return (
    <li>
      <Link href={href} className="block h-full rounded-lg border border-border bg-muted/30 bg-cover bg-center p-4 hover:bg-muted/60"
        style={mapImageUrl ? { backgroundImage: `linear-gradient(to top, rgb(0 0 0 / 0.85), rgb(0 0 0 / 0.55)), url(${mapImageUrl})` } : undefined}
      >
        <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-amber-400">{title}</h3>
        <p className="font-display text-3xl font-bold">{value}</p>
        <p className="flex items-center gap-1.5 text-sm"><HolderIcon player={record} agentIcons={agentIcons} />{record.riotId}</p>
        <p className="text-xs text-muted-foreground">
          {mapName ?? record.mapId ?? "Unknown map"} · {new Date(record.startedAt).toLocaleDateString("en-GB")}
          {note ? ` · ${note}` : ""}
        </p>
      </Link>
    </li>
  )
}
