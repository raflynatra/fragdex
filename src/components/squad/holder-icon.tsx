import { AgentIcon } from "@/components/atoms/agent-icon"
import { getContent } from "@/content/cache"
import type { openDatabase } from "@/db/connection"

export type AgentIcons = Record<string, { iconUrl: string | null; name: string }>

/** Agent icon + name for each agent id, resolved server-side so the squad components stay presentational. */
export function resolveAgentIcons(db: ReturnType<typeof openDatabase>["db"], agentIds: Iterable<string | null>): AgentIcons {
  const agentIcons: AgentIcons = {}
  for (const agentId of agentIds) {
    if (!agentId || agentIcons[agentId]) continue
    const agentRow = getContent(db, "agent", agentId)
    if (agentRow) agentIcons[agentId] = { iconUrl: agentRow.iconUrl ?? null, name: agentRow.name ?? agentId }
  }
  return agentIcons
}

/** A holder's player card (decorative: the Riot ID is beside it), else their main-agent avatar, else a generic glyph. */
export function HolderIcon({ player, cardUrl, agentIcons, size = "sm" }: {
  player: { riotId: string; agentId: string | null }
  cardUrl?: string
  agentIcons: AgentIcons
  size?: "default" | "sm" | "lg"
}) {
  if (cardUrl) return <span aria-hidden className="inline-flex shrink-0"><AgentIcon iconUrl={cardUrl} name={player.riotId} size={size} showTitle={false} /></span>
  const agentIcon = player.agentId ? agentIcons[player.agentId] : undefined
  return <AgentIcon iconUrl={agentIcon?.iconUrl ?? null} name={agentIcon?.name ?? player.riotId} size={size} />
}
