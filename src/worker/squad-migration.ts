import { count, eq } from "drizzle-orm"
import { players, squadPlayers, squads } from "@/db/schema"
import { LEGACY_SQUAD_SLUG } from "@/db/squads"
import type { Database } from "./normalize/raw-store"

/**
 * One-time, idempotent (ADR-007): when legacy players exist and no Squad does, creates the Squad "Squad" (no Owner yet; the
 * Operator claims it) holding every legacy player, removed ones keeping their removal time. Returns whether it migrated.
 */
export function migrateLegacyPlayersIntoSquad(db: Database, now: () => number = Date.now) {
  return db.transaction((transaction) => {
    if ((transaction.select({ total: count() }).from(squads).get()?.total ?? 0) > 0) return false
    const legacyPlayers = transaction.select().from(players).all()
    if (!legacyPlayers.length) return false
    const squad = transaction.insert(squads).values({ name: "Squad", slug: LEGACY_SQUAD_SLUG, createdAt: now() }).returning({ id: squads.id }).get()
    transaction.insert(squadPlayers).values(legacyPlayers.map((player) => ({
      squadId: squad.id, puuid: player.puuid, status: player.status, removedAt: player.removedAt, addedAt: now(),
    }))).run()
    return true
  }, { behavior: "immediate" })
}

/**
 * Interim (until per-Squad editing, #165): the Players editor still writes `players`, so mirror its adds and removals into the
 * migrated Squad. No-op when that Squad does not exist.
 */
export function mirrorPlayerIntoLegacySquad(db: Database, puuids: string[], status: "active" | "removed", now: () => number = Date.now) {
  const squad = db.select({ id: squads.id }).from(squads).where(eq(squads.slug, LEGACY_SQUAD_SLUG)).get()
  if (!squad) return
  for (const puuid of puuids) {
    const removedAt = status === "removed" ? now() : null
    db.insert(squadPlayers).values({ squadId: squad.id, puuid, status, removedAt, addedAt: now() })
      .onConflictDoUpdate({ target: [squadPlayers.squadId, squadPlayers.puuid], set: { status, removedAt } }).run()
  }
}
