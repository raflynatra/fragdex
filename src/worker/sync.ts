import { eq } from "drizzle-orm"
import type { TrackedPlayersConfig } from "@/config/tracked-players"
import { playerAliases, players, syncJobs } from "@/db/schema"
import type { HenrikClient } from "@/lib/henrikdev/client"
import { normalizeMatch } from "./normalize/normalize"
import { storeRawMatch, type Database } from "./normalize/raw-store"

/**
 * Tracer slice: resolves the first configured player, queues one Sync job and runs it
 * (page 0, no stop rule). Returns the job id. The job ends done or failed, never left running.
 * ponytail: first player only, no job polling loop, reconcile, backfill; add with T6.2/T6.3/T6.5.
 */
export async function runTracerSync(db: Database, henrik: HenrikClient, config: TrackedPlayersConfig, now: () => number = Date.now) {
  const { riotId, region } = config.players[0]
  const [name, tag] = riotId.split("#")

  const account = await henrik.getAccount(name, tag)
  db.insert(players)
    .values({ puuid: account.puuid, riotId, region, isAdmin: riotId.toLowerCase() === config.admin.toLowerCase() })
    .onConflictDoUpdate({ target: players.puuid, set: { riotId, region } })
    .run()
  db.insert(playerAliases)
    .values({ riotId: riotId.toLowerCase(), puuid: account.puuid, lastSeenAt: now() })
    .onConflictDoUpdate({ target: playerAliases.riotId, set: { puuid: account.puuid, lastSeenAt: now() } })
    .run()

  const job = db.insert(syncJobs).values({ kind: "sync", puuid: account.puuid, status: "running", createdAt: now() }).returning().get()
  try {
    const fetchedMatches = await henrik.getMatches(region, account.puuid, { size: 10, start: 0 })
    let matchesSaved = 0
    for (const fetchedMatch of fetchedMatches) {
      const matchId = fetchedMatch.metadata.match_id
      storeRawMatch(db, matchId, fetchedMatch, now())
      normalizeMatch(db, matchId)
      matchesSaved++
      db.update(syncJobs).set({ progress: { page: 0, matchesSaved } }).where(eq(syncJobs.id, job.id)).run()
    }
    db.update(syncJobs).set({ status: "done", finishedAt: now() }).where(eq(syncJobs.id, job.id)).run()
  } catch (error) {
    db.update(syncJobs)
      .set({ status: "failed", error: error instanceof Error ? error.message : String(error), finishedAt: now() })
      .where(eq(syncJobs.id, job.id))
      .run()
  }
  return job.id
}
