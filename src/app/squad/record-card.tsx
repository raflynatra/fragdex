import Link from "next/link"
import type { SquadRecord } from "@/db/records"

/** One Record: title, value, holder and context, the whole card linking to its Match. */
export function RecordCard({ title, value, note, record, mapName, href }: {
  title: string
  value: string
  note?: string
  record: SquadRecord
  mapName: string | null
  href: string
}) {
  return (
    <li>
      <Link href={href} className="block h-full rounded-lg border border-border bg-muted/30 p-4 hover:bg-muted/60">
        <h3 className="text-sm font-semibold text-amber-400">{title}</h3>
        <p className="font-display text-3xl font-bold">{value}</p>
        <p className="text-sm">{record.riotId}</p>
        <p className="text-xs text-muted-foreground">
          {mapName ?? record.mapId ?? "Unknown map"} · {new Date(record.startedAt).toLocaleDateString("en-GB")}
          {note ? ` · ${note}` : ""}
        </p>
      </Link>
    </li>
  )
}
