import { readConfigStatus, writeConfigStatus } from "@/config/config-status"
import { refreshContentIfStale } from "@/content/cache"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { backfillCustomFlag } from "@/worker/normalize/normalize"
import { backfillMatchPlayerFacts } from "@/worker/normalize/match-player-facts"
import { readKeyEncryptionSecret } from "@/lib/api-key-crypto"
import { createKeyPool } from "@/worker/key-pool"
import { migrateEnvApiKeyIntoFirstSquad, migrateLegacyPlayersIntoSquad } from "@/worker/squad-migration"
import { startWorkerLoop } from "@/worker/sync"

async function main() {
  const secret = readKeyEncryptionSecret() // refuses to start, naming the variable (ADR-007)
  const { db } = openDatabase()
  migrateDatabase(db)
  const backfilled = backfillMatchPlayerFacts(db)
  if (backfilled) console.log(`[worker] filled round facts of ${backfilled} Matches`)
  const flaggedCustom = backfillCustomFlag(db)
  if (flaggedCustom) console.log(`[worker] flagged ${flaggedCustom} custom Matches as Excluded`)
  if (migrateLegacyPlayersIntoSquad(db)) console.log('[worker] migrated the existing players into the Squad "Squad"')
  // ADR-007: the legacy env key becomes the first Squad's encrypted key once; nothing reads it after that. The player list lives only in the database.
  if (migrateEnvApiKeyIntoFirstSquad(db, process.env.HENRIKDEV_API_KEY, secret)) console.log("[worker] stored the legacy API Key as the first Squad's key")
  writeConfigStatus({ ...readConfigStatus(), error: null, checkedAt: Date.now() }) // a good start clears the error an earlier failed start left in the banner
  startWorkerLoop(db, createKeyPool(db, { secret }), { refreshContent: () => refreshContentIfStale(db) })
  console.log("[worker] running: Sync at start, every 15 min and on queued jobs")
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error)
  console.error("[worker] fatal:", message)
  writeConfigStatus({ error: message, unresolvedRiotIds: [], checkedAt: Date.now() }) // overwrite a stale file so the banner shows why
  process.exit(1)
})
