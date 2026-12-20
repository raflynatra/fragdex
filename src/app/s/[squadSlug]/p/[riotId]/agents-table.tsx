import { AgentIcon } from "@/components/atoms/agent-icon"
import { DataTable, type Column } from "@/components/data-table/data-table"
import { ShareBar, WinPercent } from "@/components/data-table/win-percent"
import type { ProfileAgent } from "@/db/profile-agents"
import { formatPercent, formatStat } from "@/lib/format-stat"

const columns: Column<ProfileAgent>[] = [
  { key: "agent", label: "Agent", priority: 1, cell: (agent) => (
    <span className="flex min-w-0 items-center gap-2.5">
      <AgentIcon iconUrl={agent.iconUrl} name={agent.name} />
      <span className="min-w-0">
        <span className="block truncate font-medium" title={agent.name}>{agent.name}</span>
        {agent.role && <span className="block truncate text-xs text-muted-foreground">{agent.role}</span>}
      </span>
    </span>
  ) },
  { key: "matches", label: "Matches", priority: 1, align: "right", width: "w-10 sm:w-28", cell: (agent) => <ShareBar count={agent.matches} percent={agent.share} label="Share of Matches" /> },
  { key: "win", label: "Win%", priority: 1, align: "right", width: "w-[4.5rem] sm:w-24", cell: (agent) => <WinPercent percent={agent.winPercent} sample={agent.matches} /> },
  { key: "kd", label: "K/D", priority: 2, align: "right", cell: (agent) => formatStat(agent.kd, 2) },
  { key: "acs", label: "ACS", priority: 2, align: "right", cell: (agent) => formatStat(agent.acs) },
  { key: "adr", label: "ADR", priority: 3, align: "right", cell: (agent) => formatStat(agent.adr) },
  { key: "hs", label: "HS%", priority: 3, align: "right", cell: (agent) => formatPercent(agent.hsPercent) },
]

/** Agents tab: one row per agent played, most played first, with a share bar of the player's Matches. */
export function AgentsTable({ agents }: { agents: ProfileAgent[] }) {
  return (
    <div className="space-y-2">
      <DataTable label="Agents" columns={columns} rows={agents} rowKey={(agent) => agent.agentId} rowLabel={(agent) => agent.name} />
      <p className="text-xs text-muted-foreground">Win% is muted below 5 Matches (marked n&lt;5).</p>
    </div>
  )
}
