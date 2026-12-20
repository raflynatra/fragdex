import { resolveAgentIcons } from "@/components/squad/holder-icon"
import { getMainAgentIds } from "@/content/cache"
import { openDatabase } from "@/db/connection"
import { getPlayerEditorRows } from "@/db/player-editor"
import { currentTimeMs } from "@/lib/directory"
import { validateRegionInput } from "@/lib/tracked-player-input"
import { PlayerEditor } from "./player-editor"
import { SectionHeading } from "@/components/atoms/section-heading"

/** Settings section: the Squad's Tracked Players (add, remove with 24 h Undo, sync status). */
export async function PlayersSection({ squadId, squadSlug, carriedQuery }: { squadId: number; squadSlug: string; carriedQuery: string }) {
  const nowMs = currentTimeMs()
  const { sqlite, db } = openDatabase()
  const rows = getPlayerEditorRows(db, squadId, nowMs)
  const mainAgents = getMainAgentIds(db)
  const agentIcons = resolveAgentIcons(db, mainAgents.values())
  sqlite.close()

  const rowAgents = Object.fromEntries(rows.flatMap((row) => {
    const agentIcon = row.puuid ? agentIcons[mainAgents.get(row.puuid) ?? ""] : undefined
    return agentIcon ? [[row.id, agentIcon]] : []
  }))
  const defaultRegion = validateRegionInput(rows.find((row) => row.puuid !== null)?.region)
  return (
    <section aria-labelledby="players-heading">
      <SectionHeading as="h2" id="players-heading">Players</SectionHeading>
      <PlayerEditor rows={rows} rowAgents={rowAgents} nowMs={nowMs} squadSlug={squadSlug} carriedQuery={carriedQuery} defaultRegion={defaultRegion.ok ? defaultRegion.value : "eu"} />
    </section>
  )
}
