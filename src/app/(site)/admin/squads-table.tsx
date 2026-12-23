import { StatusPill } from "@/components/atoms/pills"
import { DataTable, type Column } from "@/components/data-table/data-table"
import { EmptyBox } from "@/components/layout/state-box"
import type { AdminSquad } from "@/db/admin-health"

const createdFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" })
const keyTones = { valid: "good", invalid: "bad", checking: "neutral" } as const

/** Read-only. The key shows as a status pill, its last 4 characters and the stored reason; never more. */
export function SquadsTable({ adminSquads, reasonsBySquadId }: { adminSquads: AdminSquad[]; reasonsBySquadId: Map<number, string[]> }) {
  if (adminSquads.length === 0) return <EmptyBox message="No Squads yet." hint="Squads appear here once a Creator makes one." />
  const columns: Column<AdminSquad>[] = [
    {
      key: "squad", label: "Squad", priority: 1,
      cell: (adminSquad) => {
        const reasons = reasonsBySquadId.get(adminSquad.id)
        return (
          <>
            <p className="flex items-center gap-1.5 truncate font-display font-semibold">
              {reasons && <span aria-hidden data-testid="squad-attention-dot" className="size-2 shrink-0 rounded-full bg-destructive" />}
              <span className="truncate">{adminSquad.name}</span>
            </p>
            {reasons && <p className="text-xs text-destructive">Needs attention: {reasons.join(", ")}</p>}
          </>
        )
      },
    },
    {
      key: "key", label: "API Key", priority: 1, width: "w-32 sm:w-44",
      cell: (adminSquad) => adminSquad.key
        ? <span className="flex flex-col items-start gap-0.5"><StatusPill tone={keyTones[adminSquad.key.status]}>{adminSquad.key.status}</StatusPill><span className="font-mono text-xs text-muted-foreground">…{adminSquad.key.last4}</span></span>
        : <StatusPill>none</StatusPill>,
    },
    { key: "owner", label: "Owner", priority: 2, width: "w-28 lg:w-36", cell: (adminSquad) => adminSquad.ownerName ?? <span className="text-muted-foreground">Unclaimed</span> },
    { key: "members", label: "Members", priority: 2, align: "right", width: "w-20", cell: (adminSquad) => adminSquad.memberCount },
    { key: "players", label: "Players", priority: 2, align: "right", width: "w-20", cell: (adminSquad) => adminSquad.activePlayerCount },
    { key: "created", label: "Created", priority: 3, width: "w-28", cell: (adminSquad) => <span className="whitespace-nowrap font-mono">{createdFormat.format(adminSquad.createdAt)}</span> },
    { key: "reason", label: "Key reason", priority: 3, width: "w-48 xl:w-64", cell: (adminSquad) => adminSquad.key?.lastError ?? <span className="text-muted-foreground">-</span> },
  ]
  return (
    <DataTable
      label="Squads" columns={columns} rows={adminSquads} rowKey={(adminSquad) => String(adminSquad.id)} rowLabel={(adminSquad) => adminSquad.name}
    />
  )
}
