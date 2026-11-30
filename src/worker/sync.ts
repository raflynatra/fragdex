import { and, asc, eq, inArray } from "drizzle-orm"
import type { TrackedPlayersConfig } from "@/config/tracked-players"
import { mmrHistory, playerAliases, players, rawMatches, syncJobs } from "@/db/schema"
import type { HenrikClient } from "@/lib/henrikdev/client"
import { normalizeMatch } from "./normalize/normalize"
import { storeRawMatch, type Database } from "./normalize/raw-store"

const PAGE_SIZE = 10
// ponytail: cap exists until Backfill (T6.3/S07) owns deep history.
export const MAX_SYNC_PAGES = 3
export const SYNC_INTERVAL_MS = 30 * 60_000 // A-7
export const JOB_POLL_MS = 2_000 // A-7

/**
 * Resolves every configured player to a PUUID and upserts player + alias rows.
 * ponytail: no rename/removal reconcile or backfill job; add with T6.2/T6.3.
 */
export async function registerConfigPlayers(db: Database, henrik: HenrikClient, config: TrackedPlayersConfig, now: () => number = Date.now) {
  for (const { riotId, region } of config.players) {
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
  }
}

/** Inserts a pending sync row unless a pending/running one exists. Returns whether it queued. */
export function enqueueSyncIfIdle(db: Database, now: () => number = Date.now) {
  const open = db.select({ id: syncJobs.id }).from(syncJobs)
    .where(and(eq(syncJobs.kind, "sync"), inArray(syncJobs.status, ["pending", "running"]))).get()
  if (open) return false
  db.insert(syncJobs).values({ kind: "sync", status: "pending", createdAt: now() }).run()
  return true
}

/** Syncs one player: pages matches until a page holds only known Matches, then appends MMR rows. */
async function syncPlayer(db: Database, henrik: HenrikClient, player: typeof players.$inferSelect, jobId: number, now: () => number, progress: { page: number; matchesSaved: number }) {
  for (let page = 0; page < MAX_SYNC_PAGES; page++) {
    const fetchedMatches = await henrik.getMatches(player.region, player.puuid, { size: PAGE_SIZE, start: page * PAGE_SIZE })
    const matchIds = fetchedMatches.map((fetchedMatch) => fetchedMatch.metadata.match_id)
    const knownIds = new Set(
      matchIds.length ? db.select({ id: rawMatches.matchId }).from(rawMatches).where(inArray(rawMatches.matchId, matchIds)).all().map((row) => row.id) : [],
    )
    for (const fetchedMatch of fetchedMatches) {
      const matchId = fetchedMatch.metadata.match_id
      if (knownIds.has(matchId)) continue
      storeRawMatch(db, matchId, fetchedMatch, now())
      try {
        normalizeMatch(db, matchId)
      } catch (error) {
        // A stored-but-unnormalized Match would look "known" next Sync and never be derived; drop it so it is retried.
        db.delete(rawMatches).where(eq(rawMatches.matchId, matchId)).run()
        throw error
      }
      progress.matchesSaved++
    }
    progress.page = page
    db.update(syncJobs).set({ progress: { ...progress } }).where(eq(syncJobs.id, jobId)).run()
    if (fetchedMatches.length < PAGE_SIZE || matchIds.every((matchId) => knownIds.has(matchId))) break
  }

  // The API returns only the newest 20 Competitive entries; rows already stored are kept, new ones appended.
  const { history } = await henrik.getMmrHistory(player.region, player.puuid)
  for (const entry of history) {
    db.insert(mmrHistory).values({
      puuid: player.puuid,
      matchId: entry.match_id,
      rr: entry.rr,
      rrChange: entry.last_change,
      rrBefore: entry.rr_before_update,
      elo: entry.elo,
      tierId: entry.tier.id,
      tierBeforeId: entry.tier_before_update.id,
      seasonId: entry.season.id,
      date: Date.parse(entry.date),
      isPlacement: entry.is_placement_match,
    }).onConflictDoNothing().run()
  }
}

/** Runs one claimed sync job over its player (or every active player). Ends done or failed, never left running. */
export async function runSyncJob(db: Database, henrik: HenrikClient, jobId: number, now: () => number = Date.now) {
  const job = db.select().from(syncJobs).where(eq(syncJobs.id, jobId)).get()!
  const progress = { page: 0, matchesSaved: 0 }
  try {
    const targets = db.select().from(players)
      .where(job.puuid ? eq(players.puuid, job.puuid) : eq(players.status, "active")).all()
    for (const player of targets) await syncPlayer(db, henrik, player, jobId, now, progress)
    db.update(syncJobs).set({ status: "done", progress, finishedAt: now() }).where(eq(syncJobs.id, jobId)).run()
  } catch (error) {
    db.update(syncJobs)
      .set({ status: "failed", error: error instanceof Error ? error.message : String(error), finishedAt: now() })
      .where(eq(syncJobs.id, jobId))
      .run()
  }
}

/** Claims the oldest pending sync job (set running) and runs it. Returns false when none is pending. */
export async function processNextJob(db: Database, henrik: HenrikClient, now: () => number = Date.now) {
  const pending = db.select({ id: syncJobs.id }).from(syncJobs)
    .where(and(eq(syncJobs.kind, "sync"), eq(syncJobs.status, "pending"))).orderBy(asc(syncJobs.createdAt), asc(syncJobs.id)).get()
  if (!pending) return false
  db.update(syncJobs).set({ status: "running" }).where(eq(syncJobs.id, pending.id)).run()
  await runSyncJob(db, henrik, pending.id, now)
  return true
}

/**
 * Worker loop: polls for jobs every 2 s and queues a Sync at start and every 30 min. Jobs run one at a time.
 * Rows left "running" by a crashed worker are failed first so they do not block queuing.
 * ponytail: backfill/purge jobs are not claimed here; add with T6.3/T6.5.
 */
export function startWorkerLoop(db: Database, henrik: HenrikClient, options: { pollMs?: number; intervalMs?: number; now?: () => number } = {}) {
  const { pollMs = JOB_POLL_MS, intervalMs = SYNC_INTERVAL_MS, now = Date.now } = options
  db.update(syncJobs).set({ status: "failed", error: "worker restarted", finishedAt: now() })
    .where(and(eq(syncJobs.kind, "sync"), eq(syncJobs.status, "running"))).run()
  enqueueSyncIfIdle(db, now)
  let busy = false
  const pollTimer = setInterval(async () => {
    if (busy) return
    busy = true
    try {
      while (await processNextJob(db, henrik, now));
    } catch (error) {
      console.error("[worker] job loop error:", error instanceof Error ? error.message : error)
    } finally {
      busy = false
    }
  }, pollMs)
  const syncTimer = setInterval(() => enqueueSyncIfIdle(db, now), intervalMs)
  return () => {
    clearInterval(pollTimer)
    clearInterval(syncTimer)
  }
}
