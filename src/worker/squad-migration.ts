import { asc, count, eq } from "drizzle-orm"
import { players, squadApiKeys, squadPlayers, squads } from "@/db/schema"
import { saveSquadApiKey } from "@/db/squad-api-keys"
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
 * One-time, idempotent (ADR-007): encrypts the legacy env key into the first Squad's API Key, as "checking" with a verify_key job.
 * Only while that Squad is still unowned (the Operator has not claimed it) and has no key, so a key the Owner later removes is never
 * restored from the environment. The caller passes the env value; nothing else reads it. Returns whether it stored a key.
 */
export function migrateEnvApiKeyIntoFirstSquad(db: Database, legacyEnvKey: string | undefined, secret: string, now: () => number = Date.now) {
  const plainKey = legacyEnvKey?.trim()
  if (!plainKey) return false
  const firstSquad = db.select({ id: squads.id, ownerUserId: squads.ownerUserId }).from(squads).orderBy(asc(squads.id)).get()
  if (!firstSquad || firstSquad.ownerUserId !== null) return false
  if (db.select({ squadId: squadApiKeys.squadId }).from(squadApiKeys).where(eq(squadApiKeys.squadId, firstSquad.id)).get()) return false
  saveSquadApiKey(db, firstSquad.id, plainKey, secret, now())
  return true
}
