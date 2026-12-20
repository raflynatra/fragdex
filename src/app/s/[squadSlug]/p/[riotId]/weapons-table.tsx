import { AgentIcon } from "@/components/atoms/agent-icon"
import { DataTable, type Column } from "@/components/data-table/data-table"
import { ShareBar } from "@/components/data-table/win-percent"
import type { ProfileWeapon } from "@/db/profile-weapons"
import { formatKd, formatPercent } from "@/lib/format-stat"

const columns: Column<ProfileWeapon>[] = [
  { key: "weapon", label: "Weapon", priority: 1, cell: (weapon) => (
    <span className="flex min-w-0 items-center gap-2.5">
      {weapon.artUrl
        // eslint-disable-next-line @next/next/no-img-element -- hot-linked valorant-api art, as the other tabs
        ? <img src={weapon.artUrl} alt="" className="h-8 w-12 shrink-0 object-contain sm:w-16" />
        : <AgentIcon iconUrl={null} name={weapon.name} className="shrink-0" />}
      <span className="min-w-0">
        <span className="block truncate font-medium" title={weapon.name}>{weapon.name}</span>
        {weapon.category && <span className="block truncate text-xs text-muted-foreground">{weapon.category}</span>}
      </span>
    </span>
  ) },
  { key: "kills", label: "Kills", priority: 1, align: "right", width: "w-12 sm:w-28", cell: (weapon) => <ShareBar count={weapon.kills} percent={weapon.share} label="Share of weapon kills" /> },
  { key: "share", label: "Share", priority: 2, align: "right", cell: (weapon) => formatPercent(weapon.share) },
  { key: "kd", label: "K/D", priority: 2, align: "right", cell: (weapon) => formatKd(weapon.kd) },
  { key: "longest", label: "Longest kill", priority: 3, align: "right", width: "w-24", cell: (weapon) => (weapon.longestKillM === null ? "–" : `${weapon.longestKillM.toFixed(1)} m`) },
]

/** Weapons tab: one row per weapon, most kills first, with a share bar of the player's weapon kills. K/D with the weapon (kills / deaths to it; v1.1 #138). No HS%. */
export function WeaponsTable({ weapons }: { weapons: ProfileWeapon[] }) {
  return <DataTable label="Weapons" columns={columns} rows={weapons} rowKey={(weapon) => weapon.weaponId} rowLabel={(weapon) => weapon.name} />
}
