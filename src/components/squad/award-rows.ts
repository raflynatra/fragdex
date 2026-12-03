import { Crosshair, Flame, Shield, Swords, Target, Timer, TrendingUp, Trophy, Users, type LucideIcon } from "lucide-react"
import type { AwardKey } from "@/db/awards"
import { formatPercent, formatStat } from "@/lib/format-stat"

export const AWARD_ROWS: Record<AwardKey, { icon: LucideIcon; name: string; stat: string; format: (value: number) => string }> = {
  topFragger: { icon: Crosshair, name: "Top Fragger", stat: "ACS", format: (value) => formatStat(value) },
  sharpshooter: { icon: Target, name: "Sharpshooter", stat: "HS%", format: formatPercent },
  damageDealer: { icon: Flame, name: "Damage Dealer", stat: "ADR", format: (value) => formatStat(value) },
  opener: { icon: Swords, name: "Opener", stat: "First Bloods per Match", format: (value) => formatStat(value, 2) },
  clutchMaster: { icon: Shield, name: "Clutch Master", stat: "Clutches won", format: (value) => String(value) },
  teamPlayer: { icon: Users, name: "Team Player", stat: "KAST", format: formatPercent },
  winner: { icon: Trophy, name: "Winner", stat: "Win%", format: formatPercent },
  climber: { icon: TrendingUp, name: "Climber", stat: "RR gained, since tracking began", format: (value) => `+${value} RR` },
  grinder: { icon: Timer, name: "Grinder", stat: "Matches played", format: (value) => String(value) },
}
