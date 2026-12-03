import { AgentIcon } from "@/components/atoms/agent-icon"
import { cn } from "cn"
import { winPercentTone } from "./top-maps"
import type { ProfileAgent } from "@/db/profile-agents"
import { formatPercent, formatStat } from "@/lib/format-stat"

/** Agents tab: one row per agent played, most played first, with a share bar of the player's Matches. */
export function AgentsTable({ agents }: { agents: ProfileAgent[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table aria-label="Agents" className="w-full text-sm tabular-nums">
        <thead className="text-xs uppercase tracking-wide text-muted-foreground">
          <tr className="text-right">
            <th scope="col" className="p-3 text-left font-medium">Agent</th>
            <th scope="col" className="p-3 text-left font-medium">Matches</th>
            <th scope="col" className="p-3 font-medium">Win%</th>
            <th scope="col" className="p-3 font-medium">K/D</th>
            <th scope="col" className="p-3 font-medium">ACS</th>
            <th scope="col" className="p-3 font-medium">ADR</th>
            <th scope="col" className="p-3 font-medium">HS%</th>
          </tr>
        </thead>
        <tbody>
          {agents.map((agent) => (
            <tr key={agent.agentId} className="border-t border-border text-right">
              <td className="p-3 text-left">
                <span className="flex items-center gap-3">
                  <AgentIcon iconUrl={agent.iconUrl} name={agent.name} />
                  <span>
                    <span className="block font-medium">{agent.name}</span>
                    {agent.role && <span className="block text-xs text-muted-foreground">{agent.role}</span>}
                  </span>
                </span>
              </td>
              <td className="p-3 text-left">
                <span className="flex items-center gap-2">
                  <span className="w-6 text-right">{agent.matches}</span>
                  <span className="h-2 w-32 overflow-hidden rounded-full bg-muted" role="meter" aria-label="Share of Matches" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(agent.share)} aria-valuetext={`${agent.share.toFixed(0)}%`}>
                    <span className="block h-full bg-primary" style={{ width: `${agent.share}%` }} />
                  </span>
                </span>
              </td>
              <td className={cn("p-3 font-semibold", winPercentTone(agent.winPercent))}>{formatPercent(agent.winPercent)}</td>
              <td className="p-3">{formatStat(agent.kd, 2)}</td>
              <td className="p-3">{formatStat(agent.acs)}</td>
              <td className="p-3">{formatStat(agent.adr)}</td>
              <td className="p-3">{formatPercent(agent.hsPercent)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
