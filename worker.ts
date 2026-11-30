import { loadTrackedPlayersConfig } from "@/config/tracked-players"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { createHenrikClient } from "@/lib/henrikdev/client"
import { runTracerSync } from "@/worker/sync"

async function main() {
  const { db } = openDatabase()
  migrateDatabase(db)
  const config = loadTrackedPlayersConfig()
  try {
    const jobId = await runTracerSync(db, createHenrikClient(), config)
    console.log(`[worker] sync job ${jobId} finished`)
  } catch (error) {
    console.error("[worker] could not resolve the Tracked Player:", error instanceof Error ? error.message : error)
  }
  // ponytail: stay alive so `npm start` keeps both processes; the future job loop replaces this.
  setInterval(() => {}, 1 << 30)
}

main().catch((error) => {
  console.error("[worker] fatal:", error instanceof Error ? error.message : error)
  process.exit(1)
})
