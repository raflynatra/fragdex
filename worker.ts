import { writeConfigStatus } from "@/config/config-status"
import { refreshContentIfStale } from "@/content/cache"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { backfillCustomFlag } from "@/worker/normalize/normalize"
import { backfillMatchPlayerFacts } from "@/worker/normalize/match-player-facts"
import { createHenrikClient } from "@/lib/henrikdev/client"
import { importTrackedPlayersIfEmpty } from "@/worker/reconcile"
import { migrateLegacyPlayersIntoSquad } from "@/worker/squad-migration"
import { startWorkerLoop, SYNC_INTERVAL_MS } from "@/worker/sync"

async function main() {
  const { db } = openDatabase()
  migrateDatabase(db)
  const backfilled = backfillMatchPlayerFacts(db)
  if (backfilled) console.log(`[worker] filled round facts of ${backfilled} Matches`)
  const flaggedCustom = backfillCustomFlag(db)
  if (flaggedCustom) console.log(`[worker] flagged ${flaggedCustom} custom Matches as Excluded`)
  if (migrateLegacyPlayersIntoSquad(db)) console.log('[worker] migrated the existing players into the Squad "Squad"')
  const henrik = createHenrikClient()
  // ADR 005: the database owns the list; the file is imported once into an empty database, never watched.
  if (!(await importTrackedPlayersIfEmpty(db, henrik))) {
    const retryTimer = setInterval(() => void importTrackedPlayersIfEmpty(db, henrik).then((done) => done && clearInterval(retryTimer)), SYNC_INTERVAL_MS)
  }
  startWorkerLoop(db, henrik, { refreshContent: () => refreshContentIfStale(db) })
  console.log("[worker] running: Sync at start, every 30 min and on queued jobs")
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error)
  console.error("[worker] fatal:", message)
  writeConfigStatus({ error: message, unresolvedRiotIds: [], checkedAt: Date.now() }) // overwrite a stale file so the banner shows why
  process.exit(1)
})
