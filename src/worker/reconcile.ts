import { existsSync } from "node:fs"
import { writeConfigStatus } from "@/config/config-status"
import { configPath, loadTrackedPlayersConfig } from "@/config/tracked-players"
import type { HenrikClient } from "@/lib/henrikdev/client"
import { players } from "@/db/schema"
import type { Database } from "./normalize/raw-store"
import { registerConfigPlayers } from "./sync"

/** Outcome of the last reconcile; the failure banner (S16) reads `error`. Process-local: the worker owns it. */
export const configStatus: { error: string | null; unresolvedRiotIds: string[]; checkedAt: number | null } = { error: null, unresolvedRiotIds: [], checkedAt: null }

/**
 * Re-reads the config and registers its players. A missing/malformed/invalid file or a failed registration keeps
 * the previous list (nothing is changed or purged), logs, and sets `configStatus.error`. Returns whether it succeeded.
 */
export async function reconcileConfig(db: Database, henrik: HenrikClient, filePath: string = configPath(), now: () => number = Date.now) {
  try {
    const config = loadTrackedPlayersConfig(filePath)
    configStatus.unresolvedRiotIds = await registerConfigPlayers(db, henrik, config, now)
    const noneResolved = config.players.length > 0 && configStatus.unresolvedRiotIds.length === config.players.length
    // Only an error while nothing is tracked yet; already registered players keep working through an outage.
    configStatus.error = noneResolved && !db.select().from(players).get() ? "no Tracked Player could be resolved" : null
  } catch (error) {
    configStatus.error = error instanceof Error ? error.message : String(error)
    console.error("[worker] config reconcile failed, keeping the previous Tracked Players:", configStatus.error)
  }
  configStatus.checkedAt = now()
  writeConfigStatus(configStatus)
  return configStatus.error === null
}

/**
 * One-time import (ADR 005): when the database has no players at all, registers the players of tracked-players.json
 * through the same path as the old reconcile. After that the file is ignored (no watching). A missing file on an
 * empty database is fine (the editor adds players). Returns true once the database has players or nothing is left to
 * do; false while the import still has to be retried (invalid file, or no player resolved).
 */
export async function importTrackedPlayersIfEmpty(db: Database, henrik: HenrikClient, filePath: string = configPath(), now: () => number = Date.now) {
  if (db.select().from(players).get()) {
    // The database owns the list now: an old invalid-file / nothing-resolved banner no longer applies.
    configStatus.error = null
    writeConfigStatus(configStatus)
    return true
  }
  if (!existsSync(filePath)) {
    writeConfigStatus(configStatus)
    return true
  }
  await reconcileConfig(db, henrik, filePath, now)
  return db.select().from(players).get() !== undefined
}
