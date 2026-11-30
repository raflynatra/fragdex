import { type FSWatcher, watch } from "node:fs"
import path from "node:path"
import { writeConfigStatus } from "@/config/config-status"
import { configPath, loadTrackedPlayersConfig } from "@/config/tracked-players"
import type { HenrikClient } from "@/lib/henrikdev/client"
import { players } from "@/db/schema"
import type { Database } from "./normalize/raw-store"
import { registerConfigPlayers, SYNC_INTERVAL_MS } from "./sync"

export const CONFIG_DEBOUNCE_MS = 500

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
 * Reconciles now, on every (debounced) change of the config file, and again each interval while the last attempt
 * failed or left a player unresolved. Resolves (after the first reconcile) to a stop function.
 * ponytail: watches the parent directory so editors that replace the file are seen; add polling if a platform drops events.
 */
export async function startConfigReconcile(db: Database, henrik: HenrikClient, options: { filePath?: string; debounceMs?: number; retryMs?: number; now?: () => number } = {}) {
  const { filePath = configPath(), debounceMs = CONFIG_DEBOUNCE_MS, retryMs = SYNC_INTERVAL_MS, now = Date.now } = options
  // One run at a time; triggers during a run collapse into a single rerun, so the last write still wins.
  let running = false
  let rerunWanted = false
  const run = async () => {
    if (running) {
      rerunWanted = true
      return
    }
    running = true
    try {
      do {
        rerunWanted = false
        await reconcileConfig(db, henrik, filePath, now)
      } while (rerunWanted)
    } finally {
      running = false
    }
  }
  await run()
  let debounceTimer: NodeJS.Timeout | undefined
  let watcher: FSWatcher | undefined
  const reportWatcherFailure = (error: unknown) => {
    watcher?.close()
    watcher = undefined
    configStatus.error = `config watcher failed: ${error instanceof Error ? error.message : String(error)}`
    console.error("[worker]", configStatus.error)
    writeConfigStatus(configStatus)
  }
  const watchConfigDirectory = () => {
    try {
      watcher = watch(path.dirname(path.resolve(filePath)), (_eventType, changedFileName) => {
        if (changedFileName && changedFileName !== path.basename(filePath)) return
        clearTimeout(debounceTimer)
        debounceTimer = setTimeout(() => void run(), debounceMs)
      })
      watcher.on("error", reportWatcherFailure)
    } catch (error) {
      reportWatcherFailure(error)
    }
  }
  watchConfigDirectory()
  const retryTimer = setInterval(() => {
    if (!watcher) watchConfigDirectory() // the directory may be back
    if (configStatus.error || configStatus.unresolvedRiotIds.length) void run()
  }, retryMs)
  return () => {
    watcher?.close()
    clearTimeout(debounceTimer)
    clearInterval(retryTimer)
  }
}
