import { eq } from "drizzle-orm"
import { players, squadPlayers } from "@/db/schema"
import type { Database } from "./normalize/raw-store"

/**
 * A player is tracked (synced, backfilled) while any Squad has an active row for them; the 24 h purge starts only once no Squad
 * does, counted from the latest removal (ADR-007). Keeps `players.status` / `removedAt`, which sync, backfill and purge read, in
 * step with the `squad_players` rows. A player in no Squad (config import before the Squad exists) is left as it is.
 */
export function refreshPlayerTracking(db: Database, puuid: string) {
  const squadRows = db.select().from(squadPlayers).where(eq(squadPlayers.puuid, puuid)).all()
  if (!squadRows.length) return
  const isTracked = squadRows.some((squadRow) => squadRow.status === "active")
  const latestRemovedAt = Math.max(...squadRows.map((squadRow) => squadRow.removedAt ?? 0))
  db.update(players).set(isTracked ? { status: "active", removedAt: null } : { status: "removed", removedAt: latestRemovedAt }).where(eq(players.puuid, puuid)).run()
}
