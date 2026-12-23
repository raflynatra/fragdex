import { resolveAgentIcons } from "@/components/squad/holder-icon"
import { getMainAgentIds } from "@/content/cache"
import { openDatabase } from "@/db/connection"
import { getPlayerCardUrls } from "@/db/player-cards"
import { getPlayerEditorRows } from "@/db/player-editor"
import { currentTimeMs } from "@/lib/directory"
import { validateRegionInput } from "@/lib/tracked-player-input"
import { PlayerEditor } from "./player-editor"

/** Settings section: the Squad's Tracked Players (add, remove with 24 h Undo, sync status). */
export async function PlayersSection({ squadId, squadSlug, carriedQuery }: { squadId: number; squadSlug: string; carriedQuery: string }) {
  const nowMs = currentTimeMs()
  const { sqlite, db } = openDatabase()
  const rows = getPlayerEditorRows(db, squadId, nowMs)
  const mainAgents = getMainAgentIds(db)
  const agentIcons = resolveAgentIcons(db, mainAgents.values())
  const cardUrls = getPlayerCardUrls(db, rows.flatMap((row) => row.puuid ?? []))
  sqlite.close()

  // The player card, else the main agent.
  const rowAgents = Object.fromEntries(rows.flatMap((row) => {
    const cardUrl = row.puuid ? cardUrls.get(row.puuid) : undefined
    if (cardUrl) return [[row.id, { iconUrl: cardUrl, name: row.riotId }]]
    const agentIcon = row.puuid ? agentIcons[mainAgents.get(row.puuid) ?? ""] : undefined
    return agentIcon ? [[row.id, agentIcon]] : []
  }))
  const defaultRegion = validateRegionInput(rows.find((row) => row.puuid !== null)?.region)
  return (
    <section aria-label="Tracked players">
      <PlayerEditor rows={rows} rowAgents={rowAgents} nowMs={nowMs} squadSlug={squadSlug} carriedQuery={carriedQuery} defaultRegion={defaultRegion.ok ? defaultRegion.value : "eu"} />
    </section>
  )
}
