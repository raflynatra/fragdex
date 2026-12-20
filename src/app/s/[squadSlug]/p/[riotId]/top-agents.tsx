import Link from "next/link"
import type { ProfileAgent } from "@/db/profile-agents"
import { formatPercent, formatStat } from "@/lib/format-stat"
import { cn } from "@/lib/utils"
import { AgentPortrait } from "./agent-portrait"
import { winPercentTone } from "./top-maps"
import { SectionHeading } from "@/components/atoms/section-heading"

/** Overview: the player's three most played agents as large portrait cards (portrait right, name bottom-left, coloured Win%). */
export function TopAgents({ agents, agentsHref }: { agents: ProfileAgent[]; agentsHref: string }) {
  return (
    <section aria-labelledby="top-agents-heading" className="space-y-2">
      <div className="flex items-baseline justify-between">
        <SectionHeading as="h2" id="top-agents-heading">Top agents</SectionHeading>
        <Link href={agentsHref} className="text-sm text-muted-foreground hover:underline">All agents →</Link>
      </div>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {agents.slice(0, 3).map((agent) => (
          <li key={agent.agentId} className="relative flex h-52 flex-col justify-end overflow-hidden rounded-lg border border-border bg-muted/30 p-4">
            <div className="absolute inset-y-0 right-0 flex w-3/4 justify-end"><AgentPortrait src={agent.portraitUrl} name={agent.name} /></div>
            <div className="relative flex items-baseline justify-between gap-2">
              <p className="font-display text-xl font-semibold uppercase">{agent.name}</p>
              <p className={cn("font-display text-xl font-semibold tabular-nums", winPercentTone(agent.winPercent))}><span className="sr-only">Win% </span>{formatPercent(agent.winPercent)}</p>
            </div>
            <p className="relative text-xs tabular-nums text-muted-foreground">{agent.matches} {agent.matches === 1 ? "Match" : "Matches"} · {formatStat(agent.kd, 2)} K/D · {formatStat(agent.acs)} ACS</p>
          </li>
        ))}
      </ul>
    </section>
  )
}
