import { Suspense } from "react"
import { connection } from "next/server"
import { eq } from "drizzle-orm"
import { LoadingBox } from "@/components/layout/state-box"
import { resolveAgentIcons } from "@/components/squad/holder-icon"
import { getMainAgentIds } from "@/content/cache"
import { openDatabase } from "@/db/connection"
import { players } from "@/db/schema"
import { currentTimeMs } from "@/lib/directory"
import { VariantSwitcher } from "@/components/dev/variant-switcher"
import { parseVariant } from "@/components/dev/variants"
import { PlayerEditor, type PlayerRowData } from "./player-editor"

const MINUTE_MS = 60_000

/** Clearly fake rows (fake IDs only) so every status shows at once; the backend (#136/#137) does not exist yet. */
function sampleRows(nowMs: number): PlayerRowData[] {
  return [
    { id: "sample-backfilling", riotId: "Sample1#0001", region: "ap", isAdmin: false, status: "backfilling", percent: 41, saved: 120 },
    { id: "sample-no-total", riotId: "Sample2#0002", region: "na", isAdmin: false, status: "backfilling", percent: null, saved: 340 },
    { id: "sample-lookup", riotId: "Sample3#0003", region: "eu", isAdmin: false, status: "looking-up" },
    { id: "sample-queued", riotId: "Sample4#0004", region: "kr", isAdmin: false, status: "queued" },
    { id: "sample-removed", riotId: "Sample5#0005", region: "br", isAdmin: false, status: "removed", removedAt: nowMs - 30 * MINUTE_MS },
    { id: "sample-error", riotId: "Sample6#0006", region: "latam", isAdmin: false, status: "error", message: "Could not find Sample6#0006 in LATAM. Nothing was changed." },
  ]
}

async function PlayerList({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { act: rawAct, mode: rawMode, empty, variant } = await searchParams
  await connection() // request-time read: no build-time DB dependence
  const nowMs = currentTimeMs()
  const { sqlite, db } = openDatabase()
  const activePlayers = db.select().from(players).where(eq(players.status, "active")).all()
  const mainAgents = getMainAgentIds(db)
  const agentIcons = resolveAgentIcons(db, mainAgents.values())
  sqlite.close()

  const carriedParams = new URLSearchParams()
  if (typeof rawMode === "string") carriedParams.set("mode", rawMode)
  if (typeof rawAct === "string") carriedParams.set("act", rawAct)

  const realRows: PlayerRowData[] = activePlayers.map((player) => {
    const agentIcon = agentIcons[mainAgents.get(player.puuid) ?? ""]
    return {
      id: player.puuid,
      riotId: player.riotId,
      region: player.region.toLowerCase(),
      isAdmin: player.isAdmin,
      status: "active",
      agent: agentIcon ?? null,
    }
  })
  // `?empty=1` reaches the empty state; dev only
  const showEmpty = process.env.NODE_ENV !== "production" && empty === "1"
  const seedRows = showEmpty ? [] : [...realRows, ...sampleRows(nowMs)]
  return <PlayerEditor seedRows={seedRows} nowMs={nowMs} carriedQuery={carriedParams.toString()} variant={parseVariant(variant)} />
}

export default function PlayersPage({ searchParams }: PageProps<"/players">) {
  return (
    <div className="p-6">
      <h1 className="font-display text-2xl font-semibold uppercase tracking-wider">Players</h1>
      <Suspense fallback={<LoadingBox className="mt-4 h-64" />}>
        <PlayerList searchParams={searchParams} />
      </Suspense>
      <Suspense>
        <VariantSwitcher />
      </Suspense>
    </div>
  )
}
