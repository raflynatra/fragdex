import { loadTrackedPlayersConfig } from "@/config/tracked-players"
import { refreshContentIfStale } from "@/content/cache"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { createHenrikClient } from "@/lib/henrikdev/client"
import { startConfigReconcile } from "@/worker/reconcile"
import { startWorkerLoop } from "@/worker/sync"

async function main() {
  const { db } = openDatabase()
  migrateDatabase(db)
  loadTrackedPlayersConfig() // fail fast on a bad file at start; later bad edits keep the previous list
  const henrik = createHenrikClient()
  await startConfigReconcile(db, henrik)
  startWorkerLoop(db, henrik, { refreshContent: () => refreshContentIfStale(db) })
  console.log("[worker] running: Sync at start, every 30 min and on queued jobs")
}

main().catch((error) => {
  console.error("[worker] fatal:", error instanceof Error ? error.message : error)
  process.exit(1)
})
