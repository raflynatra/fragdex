import type { ProfileWeapon } from "@/db/profile-weapons"
import { formatKd, formatPercent } from "@/lib/format-stat"

/** Weapons tab: one row per weapon, most kills first, with a share bar of the player's weapon kills. K/D with the weapon (kills / deaths to it; v1.1 #138). No HS%. */
export function WeaponsTable({ weapons }: { weapons: ProfileWeapon[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table aria-label="Weapons" className="w-full text-sm tabular-nums">
        <thead className="text-xs uppercase tracking-wide text-muted-foreground">
          <tr className="text-right">
            <th scope="col" className="p-3 text-left font-medium">Weapon</th>
            <th scope="col" className="p-3 text-left font-medium">Kills</th>
            <th scope="col" className="p-3 font-medium">Share</th>
            <th scope="col" className="p-3 font-medium">Longest kill</th>
            <th scope="col" className="p-3 font-medium">K/D</th>
          </tr>
        </thead>
        <tbody>
          {weapons.map((weapon) => (
            <tr key={weapon.weaponId} className="border-t border-border text-right">
              <td className="p-3 text-left">
                <span className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element -- hot-linked valorant-api art, as the other tabs */}
                  {weapon.artUrl ? <img src={weapon.artUrl} alt="" className="h-8 w-16 object-contain" /> : <span className="h-8 w-16" />}
                  <span>
                    <span className="block font-medium">{weapon.name}</span>
                    {weapon.category && <span className="block text-xs text-muted-foreground">{weapon.category}</span>}
                  </span>
                </span>
              </td>
              <td className="p-3 text-left">
                <span className="flex items-center gap-2">
                  <span className="w-8 text-right">{weapon.kills}</span>
                  <span className="h-2 w-32 overflow-hidden rounded-full bg-muted" role="meter" aria-label="Share of weapon kills" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(weapon.share)} aria-valuetext={`${weapon.share.toFixed(0)}%`}>
                    <span className="block h-full bg-primary" style={{ width: `${weapon.share}%` }} />
                  </span>
                </span>
              </td>
              <td className="p-3">{formatPercent(weapon.share)}</td>
              <td className="p-3">{weapon.longestKillM === null ? "" : `${weapon.longestKillM.toFixed(1)} m`}</td>
              <td className="p-3">{formatKd(weapon.kd)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
