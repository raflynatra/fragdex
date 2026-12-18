import Link from "next/link"
import { cn } from "cn"
import { AgentIcon } from "@/components/atoms/agent-icon"
import { winPercentTone } from "@/app/s/[squadSlug]/p/[riotId]/top-maps"
import { PROFILE_TABS } from "@/lib/profile"
import { RANK_PLACEMENT_MATCHES } from "@/lib/directory"
import { formatPercent, formatPerformanceScore, formatStat } from "@/lib/format-stat"
import type { ProfileOverviewStats } from "@/db/profile-stats"
import type { ProfileProto } from "./profile-data"

const TAB_LABELS: Record<(typeof PROFILE_TABS)[number], string> = { overview: "Overview", matches: "Matches", agents: "Agents", maps: "Maps", weapons: "Weapons", teammates: "Teammates" }

/** Tab strip as in production (the other tabs are #192's), plus a right-edge fade on narrow screens so the clipped tabs read as scrollable. Links are inert here. */
export function ProtoTabs({ proto }: { proto: ProfileProto }) {
  return (
    <nav aria-label="Profile sections" className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border max-sm:[mask-image:linear-gradient(to_right,black_88%,transparent)]">
      {PROFILE_TABS.map((tab) => {
        const count = tab === "overview" ? undefined : proto.tabCounts[tab]
        return (
          <Link key={tab} href="#" aria-current={tab === "overview" ? "page" : undefined}
            className={cn("-mb-px flex min-h-11 items-center whitespace-nowrap border-b-2 px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring", tab === "overview" ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {TAB_LABELS[tab]}
            {count !== undefined && <span className="ml-1.5 font-mono text-xs text-muted-foreground">{count}</span>}
          </Link>
        )
      })}
    </nav>
  )
}

export const STAT_DEFS: { key: keyof ProfileOverviewStats; label: string; format: (value: number | null) => string }[] = [
  { key: "performanceScore", label: "Performance Score", format: formatPerformanceScore },
  { key: "acs", label: "ACS", format: (value) => formatStat(value) },
  { key: "kd", label: "K/D", format: (value) => formatStat(value, 2) },
  { key: "adr", label: "ADR", format: (value) => formatStat(value) },
  { key: "hsPercent", label: "HS%", format: formatPercent },
  { key: "kast", label: "KAST", format: (value) => formatPercent(value) },
]

/** The Squad Standing for one stat: text, whether it is the best, and a 0-1 fill (1 = best). Null standing = under the 10-Match threshold. */
export function standingOf(proto: ProfileProto, key: keyof ProfileOverviewStats) {
  const standing = proto.standings?.[key]
  if (!proto.standings) return { text: `${proto.matchCount}/${RANK_PLACEMENT_MATCHES} to rank`, isBest: false, fill: 0, position: null as number | null, rankedCount: 0 }
  if (!standing) return { text: "—", isBest: false, fill: 0, position: null, rankedCount: 0 }
  return {
    text: standing.isBest ? "Best in squad" : `#${standing.position} of ${standing.rankedCount}`,
    isBest: standing.isBest,
    fill: standing.rankedCount > 1 ? (standing.rankedCount - standing.position) / (standing.rankedCount - 1) : 1,
    position: standing.position,
    rankedCount: standing.rankedCount,
  }
}

/** Round impact with a per-Match rate or conversion so the raw counts have a baseline (audit Overview 5). */
export function RoundImpactRates({ proto, className }: { proto: ProfileProto; className?: string }) {
  const impact = proto.roundImpact
  if (!impact) return null
  const perMatch = (count: number) => (proto.matchCount ? (count / proto.matchCount).toFixed(1) : "—")
  const { threeK, fourK, fiveK } = impact.multiKills
  const items = [
    { label: "First Bloods", value: impact.firstBloods, detail: `${perMatch(impact.firstBloods)} per Match` },
    { label: "Clutches won", value: impact.clutchesWon, detail: impact.clutchesPlayed ? `${Math.round((impact.clutchesWon / impact.clutchesPlayed) * 100)}% of ${impact.clutchesPlayed} played` : "none played" },
    { label: "Multi-kills", value: threeK + fourK + fiveK, detail: `${perMatch(threeK + fourK + fiveK)} per Match · 3K ${threeK} · 4K ${fourK} · 5K ${fiveK}` },
  ]
  return (
    <div className={cn("grid grid-cols-3 divide-x divide-border overflow-hidden rounded-lg border border-border bg-muted/30", className)}>
      {items.map((item) => (
        <div key={item.label} className="min-w-0 p-3 sm:p-4">
          <p className="truncate text-xs text-muted-foreground">{item.label}</p>
          <p className="font-display text-2xl font-semibold tabular-nums sm:text-3xl">{item.value}</p>
          <p className="text-xs leading-snug text-muted-foreground">{item.detail}</p>
        </div>
      ))}
    </div>
  )
}

/** Top agents as compact rows with the icon always visible: no tall art tiles that look broken without a portrait (audit Overview 6-8). */
export function AgentRows({ agents, className }: { agents: ProfileProto["agents"]; className?: string }) {
  return (
    <section aria-label="Top agents" className={cn("space-y-2 rounded-lg border border-border bg-muted/30 p-4", className)}>
      <h2 className="text-sm font-semibold text-muted-foreground">Top agents</h2>
      <ul className="space-y-2">
        {agents.slice(0, 3).map((agent) => (
          <li key={agent.agentId} className="flex items-center gap-3 text-sm tabular-nums">
            <AgentIcon iconUrl={agent.iconUrl} name={agent.name} />
            <span className="min-w-0 flex-1"><span className="block truncate font-medium">{agent.name}</span><span className="block truncate text-xs text-muted-foreground">{agent.matches} Matches · {formatStat(agent.kd, 2)} K/D · {formatStat(agent.acs)} ACS</span></span>
            <span className={cn("font-semibold", winPercentTone(agent.winPercent))}><span className="sr-only">Win% </span>{formatPercent(agent.winPercent)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function CompareButton({ className }: { className?: string }) {
  return <Link href="#" className={cn("inline-flex min-h-9 shrink-0 items-center rounded-lg border border-border bg-background/60 px-3 text-sm font-medium hover:bg-muted", className)}>Compare</Link>
}

/** Splash + dark overlay band behind the hero, full width (the shell's content area has no gutter). */
export function HeroBand({ proto, className, children }: { proto: ProfileProto; className?: string; children: React.ReactNode }) {
  return (
    <header className={cn("relative overflow-hidden border-b border-border bg-card bg-cover bg-center", className)}
      style={proto.mapSplashUrl ? { backgroundImage: `linear-gradient(rgb(0 0 0 / 0.72), rgb(0 0 0 / 0.72)), url(${proto.mapSplashUrl})` } : undefined}>
      {children}
    </header>
  )
}

export function lastTenRecord(lastTen: ProfileProto["lastTen"]) {
  const wins = lastTen.filter((result) => result === "W").length
  const losses = lastTen.filter((result) => result === "L").length
  return `${wins}W ${losses}L`
}

export const subline = (proto: ProfileProto) => `Tracked Player · ${proto.matchCount} Matches ${proto.isAllTime ? "all-time" : (proto.actLabel ?? "this Act")}`
