import { Suspense } from "react"
import { LEGACY_SQUAD_SLUG } from "@/db/squads"
import { requireSquadAccess } from "@/lib/squad-access"
import { LoadingBox } from "@/components/layout/state-box"
import { resolveAgentIcons } from "@/components/squad/holder-icon"
import { getMainAgentIds } from "@/content/cache"
import { openDatabase } from "@/db/connection"
import { getPlayerEditorRows } from "@/db/player-editor"
import { currentTimeMs } from "@/lib/directory"
import { validateRegionInput } from "@/lib/tracked-player-input"
import { PlayerEditor } from "./player-editor"

async function PlayerList({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { act: rawAct, mode: rawMode } = await searchParams
  const { slug } = await requireSquadAccess(LEGACY_SQUAD_SLUG, { role: "owner" }) // interim until #165: Owner only, not-found for everyone else (also the request-time read)
  const nowMs = currentTimeMs()
  const { sqlite, db } = openDatabase()
  const rows = getPlayerEditorRows(db, nowMs)
  const mainAgents = getMainAgentIds(db)
  const agentIcons = resolveAgentIcons(db, mainAgents.values())
  sqlite.close()

  const carriedParams = new URLSearchParams()
  if (typeof rawMode === "string") carriedParams.set("mode", rawMode)
  if (typeof rawAct === "string") carriedParams.set("act", rawAct)
  const rowAgents = Object.fromEntries(rows.flatMap((row) => {
    const agentIcon = row.puuid ? agentIcons[mainAgents.get(row.puuid) ?? ""] : undefined
    return agentIcon ? [[row.id, agentIcon]] : []
  }))
  const adminRegion = validateRegionInput(rows.find((row) => row.isAdmin)?.region)
  return <PlayerEditor rows={rows} rowAgents={rowAgents} nowMs={nowMs} squadSlug={slug} carriedQuery={carriedParams.toString()} defaultRegion={adminRegion.ok ? adminRegion.value : "eu"} />
}

export default function PlayersPage({ searchParams }: PageProps<"/players">) {
  return (
    <div className="p-6">
      <h1 className="font-display text-2xl font-semibold uppercase tracking-wider">Players</h1>
      <Suspense fallback={<LoadingBox className="mt-4 h-64" />}>
        <PlayerList searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
