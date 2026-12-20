import type { ProfileAgent } from "@/db/profile-agents"
import { formatPercent, formatStat } from "@/lib/format-stat"
import { cn } from "@/lib/utils"
import { AgentIcon } from "@/components/atoms/agent-icon"
import { winPercentTone } from "./top-maps"
import { SectionHeading } from "@/components/atoms/section-heading"

/** Overview sidebar: the player's three most played agents as compact rows (icon, name, Matches · K/D · ACS, coloured Win%). */
export function TopAgents({ agents, agentsHref }: { agents: ProfileAgent[]; agentsHref: string }) {
  return (
    <section aria-labelledby="top-agents-heading" className="space-y-2 rounded-lg border border-border bg-muted/30 p-4">
      <SectionHeading as="h2" id="top-agents-heading" action={{ label: "All agents", href: agentsHref }}>Top agents</SectionHeading>
      <ul className="space-y-2">
        {agents.slice(0, 3).map((agent) => (
          <li key={agent.agentId} className="flex items-center gap-3 text-sm tabular-nums">
            <AgentIcon iconUrl={agent.iconUrl} name={agent.name} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{agent.name}</span>
              <span className="block truncate text-xs text-muted-foreground">{agent.matches} {agent.matches === 1 ? "Match" : "Matches"} · {formatStat(agent.kd, 2)} K/D · {formatStat(agent.acs)} ACS</span>
            </span>
            <span className={cn("font-semibold", winPercentTone(agent.winPercent))}><span className="sr-only">Win% </span>{formatPercent(agent.winPercent)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
