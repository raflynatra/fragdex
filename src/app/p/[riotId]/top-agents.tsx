import type { ProfileAgent } from "@/db/profile-agents"
import { formatPercent, formatStat } from "@/lib/format-stat"

/** Overview: the player's three most played agents as portrait cards. */
export function TopAgents({ agents }: { agents: ProfileAgent[] }) {
  return (
    <section aria-label="Top agents" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {agents.slice(0, 3).map((agent) => (
        <div key={agent.agentId} className="flex items-center gap-3 overflow-hidden rounded-lg border border-border bg-muted/30 p-4">
          {agent.portraitUrl
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={agent.portraitUrl} alt={agent.name} className="h-24 w-16 shrink-0 object-contain" />
            : <div className="h-24 w-16 shrink-0 rounded-md bg-muted" aria-hidden />}
          <div className="min-w-0">
            <p className="font-display text-lg font-semibold">{agent.name}</p>
            <p className="text-xs text-muted-foreground">{agent.matches} {agent.matches === 1 ? "Match" : "Matches"}</p>
            <dl className="mt-2 grid grid-cols-3 gap-3 text-sm tabular-nums">
              {[["Win%", formatPercent(agent.winPercent)], ["K/D", formatStat(agent.kd, 2)], ["ACS", formatStat(agent.acs)]].map(([label, value]) => (
                <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd>{value}</dd></div>
              ))}
            </dl>
          </div>
        </div>
      ))}
    </section>
  )
}
