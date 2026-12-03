import { writeConfigStatus } from "@/config/config-status"
import { loadTrackedPlayersConfig } from "@/config/tracked-players"
import { refreshContentIfStale } from "@/content/cache"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { backfillCustomFlag } from "@/worker/normalize/normalize"
import { backfillMatchPlayerFacts } from "@/worker/normalize/match-player-facts"
import { createHenrikClient } from "@/lib/henrikdev/client"
import { startConfigReconcile } from "@/worker/reconcile"
import { startWorkerLoop } from "@/worker/sync"

async function main() {
  const { db } = openDatabase()
  migrateDatabase(db)
  const backfilled = backfillMatchPlayerFacts(db)
  if (backfilled) console.log(`[worker] filled round facts of ${backfilled} Matches`)
  const flaggedCustom = backfillCustomFlag(db)
  if (flaggedCustom) console.log(`[worker] flagged ${flaggedCustom} custom Matches as Excluded`)
  loadTrackedPlayersConfig() // fail fast on a bad file at start; later bad edits keep the previous list
  const henrik = createHenrikClient()
  await startConfigReconcile(db, henrik)
  startWorkerLoop(db, henrik, { refreshContent: () => refreshContentIfStale(db) })
  console.log("[worker] running: Sync at start, every 30 min and on queued jobs")
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error)
  console.error("[worker] fatal:", message)
  writeConfigStatus({ error: message, unresolvedRiotIds: [], checkedAt: Date.now() }) // overwrite a stale file so the banner shows why
  process.exit(1)
})
