import { loadTrackedPlayersConfig } from "@/config/tracked-players"
import { refreshContentIfStale } from "@/content/cache"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { createHenrikClient } from "@/lib/henrikdev/client"
import { registerConfigPlayers, startWorkerLoop } from "@/worker/sync"

async function main() {
  const { db } = openDatabase()
  migrateDatabase(db)
  const config = loadTrackedPlayersConfig()
  const henrik = createHenrikClient()
  try {
    await registerConfigPlayers(db, henrik, config)
  } catch (error) {
    console.error("[worker] could not resolve the Tracked Players:", error instanceof Error ? error.message : error)
  }
  startWorkerLoop(db, henrik, { refreshContent: () => refreshContentIfStale(db) })
  console.log("[worker] running: Sync at start, every 30 min and on queued jobs")
}

main().catch((error) => {
  console.error("[worker] fatal:", error instanceof Error ? error.message : error)
  process.exit(1)
})
