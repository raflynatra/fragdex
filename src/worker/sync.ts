import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm"
import type { TrackedPlayersConfig } from "@/config/tracked-players"
import { mmrHistory, playerAliases, players, rawMatches, squadPlayers, syncJobs } from "@/db/schema"
import type { HenrikClient } from "@/lib/henrikdev/client"
import { enqueuePurgesDue, markRemoved, purgePlayer, REMOVAL_GRACE_MS, runPurgeJob } from "./purge"
import { HenrikMissingApiKeyError } from "@/lib/henrikdev/errors"
import { normalizeMatch, refreshRemakeFlag } from "./normalize/normalize"
import { asKeyPool, withPlayerKey, type KeyPool } from "./key-pool"
import { runPlayerJob } from "./player-jobs"
import { enqueueVerifyForCheckingKeys, runVerifyKeyJob } from "./verify-key"
import { storeRawMatch, type Database } from "./normalize/raw-store"

const PAGE_SIZE = 10
// Kept at 3: Backfill owns deep history.
export const MAX_SYNC_PAGES = 3
export const SYNC_INTERVAL_MS = 15 * 60_000 // ADR-007 (was 30 min, A-7)
export const JOB_POLL_MS = 2_000 // A-7
export const CARD_REFRESH_MS = 24 * 60 * 60_000 // #247

/**
 * Registers one player: restores a removed one within the grace period (no API call), else resolves the Riot ID and
 * upserts player + alias rows (a known PUUID under a new Riot ID keeps its row and the old ID becomes an alias), then
 * queues a Backfill. An undefined `isAdmin` leaves an existing flag alone. Returns the PUUID, or null when the Riot ID cannot be resolved (nothing is changed).
 */
export async function registerPlayer(db: Database, henrik: HenrikClient, { riotId, region, isAdmin, onRegistered }: { riotId: string; region: string; isAdmin?: boolean; onRegistered?: (puuid: string) => void }, now: () => number = Date.now) {
  const removedAlias = db.select({ puuid: playerAliases.puuid }).from(playerAliases)
    .innerJoin(players, eq(players.puuid, playerAliases.puuid))
    .where(and(eq(playerAliases.riotId, riotId.toLowerCase()), eq(players.status, "removed"))).get()
  let expiredRemovedPuuid: string | null = null
  if (removedAlias) {
    const removedPlayer = db.select().from(players).where(eq(players.puuid, removedAlias.puuid)).get()!
    if (removedPlayer.removedAt != null && now() - removedPlayer.removedAt < REMOVAL_GRACE_MS) {
      db.transaction(() => {
        db.update(players).set({ riotId, region, ...(isAdmin === undefined ? {} : { isAdmin }), status: "active", removedAt: null }).where(eq(players.puuid, removedAlias.puuid)).run()
        enqueueBackfillIfNeeded(db, removedAlias.puuid, now)
        onRegistered?.(removedAlias.puuid)
      })
      return removedAlias.puuid
    }
    expiredRemovedPuuid = removedAlias.puuid // purged only once the Riot ID resolves
  }
  const [name, tag] = riotId.split("#")
  let puuid: string
  let cardId: string | undefined
  try {
    const account = await henrik.getAccount(name, tag)
    puuid = account.puuid
    cardId = account.card?.id
  } catch (error) {
    if (error instanceof HenrikMissingApiKeyError) throw error // every player would fail; surfaced as the config error
    console.warn(`[worker] could not resolve ${riotId}, keeping the known player:`, error instanceof Error ? error.message : error)
    return null
  }
  const card = { ...(cardId && { cardId }), cardCheckedAt: now() } // no card in the answer keeps the stored one
  db.transaction(() => {
    if (expiredRemovedPuuid) purgePlayer(db, expiredRemovedPuuid, now)
    const knownPlayer = db.select().from(players).where(eq(players.puuid, puuid)).get()
    if (knownPlayer && knownPlayer.riotId.toLowerCase() !== riotId.toLowerCase()) {
      db.insert(playerAliases).values({ riotId: knownPlayer.riotId.toLowerCase(), puuid, lastSeenAt: now() }).onConflictDoNothing().run()
    }
    db.insert(players)
      .values({ puuid, riotId, region, isAdmin: isAdmin ?? false, ...card })
      .onConflictDoUpdate({ target: players.puuid, set: { riotId, region, ...card, ...(isAdmin === undefined ? {} : { isAdmin }), status: "active", removedAt: null } })
      .run()
    db.insert(playerAliases)
      .values({ riotId: riotId.toLowerCase(), puuid, lastSeenAt: now() })
      .onConflictDoUpdate({ target: playerAliases.riotId, set: { puuid, lastSeenAt: now() } })
      .run()
    enqueueBackfillIfNeeded(db, puuid, now)
    onRegistered?.(puuid)
  })
  return puuid
}

/**
 * Resolves every configured player to a PUUID and upserts player + alias rows. A known PUUID under a new Riot ID
 * keeps its row (and Matches) and the old Riot ID stays as an alias. A player that cannot be resolved is warned
 * about and left as it was; the rest still register. Returns the unresolved Riot IDs. Queues a Backfill for each
 * player not yet backfilled.
 * Removal: once every config player resolved, active players absent from the config are marked removed (hidden, not
 * synced; purged after 24 h). Any unresolved player skips removal entirely, so a lookup outage never removes anyone.
 * A removed player back in the config within 24 h is restored from the DB with no API call; later, the stale data is
 * purged first and they register as new. Callers only pass a validated config, so a bad file never reaches here.
 */
export async function registerConfigPlayers(db: Database, henrik: HenrikClient, config: TrackedPlayersConfig, now: () => number = Date.now) {
  const unresolvedRiotIds: string[] = []
  const configuredPuuids = new Set<string>()
  for (const { riotId, region } of config.players) {
    const puuid = await registerPlayer(db, henrik, { riotId, region, isAdmin: riotId.toLowerCase() === config.admin.toLowerCase() }, now)
    if (puuid) configuredPuuids.add(puuid)
    else unresolvedRiotIds.push(riotId)
  }
  if (unresolvedRiotIds.length === 0) {
    const activePuuids = db.select({ puuid: players.puuid }).from(players).where(eq(players.status, "active")).all().map((row) => row.puuid)
    markRemoved(db, activePuuids.filter((puuid) => !configuredPuuids.has(puuid)), now)
  }
  return unresolvedRiotIds
}

/** Queues one backfill for a player not yet backfilled, unless one is already pending/running (a failed one is retried). */
export function enqueueBackfillIfNeeded(db: Database, puuid: string, now: () => number = Date.now) {
  const player = db.select().from(players).where(eq(players.puuid, puuid)).get()
  if (!player || player.status !== "active" || player.backfillDoneAt != null) return false
  const open = db.select({ id: syncJobs.id }).from(syncJobs)
    .where(and(eq(syncJobs.kind, "backfill"), eq(syncJobs.puuid, puuid), inArray(syncJobs.status, ["pending", "running"]))).get()
  if (open) return false
  db.insert(syncJobs).values({ kind: "backfill", puuid, status: "pending", createdAt: now() }).run()
  return true
}

/** Inserts a pending sync row unless a pending/running one exists for the same scope (one Squad, or null = every player). Returns whether it queued. */
export function enqueueSyncIfIdle(db: Database, now: () => number = Date.now, squadId: number | null = null) {
  // IMMEDIATE takes the write lock before the SELECT, so the Next.js process and the worker cannot both insert.
  return db.transaction((transaction) => {
    const open = transaction.select({ id: syncJobs.id }).from(syncJobs)
      .where(and(eq(syncJobs.kind, "sync"), inArray(syncJobs.status, ["pending", "running"]), squadId === null ? isNull(syncJobs.squadId) : eq(syncJobs.squadId, squadId))).get()
    if (open) return false
    transaction.insert(syncJobs).values({ kind: "sync", squadId, status: "pending", createdAt: now() }).run()
    return true
  }, { behavior: "immediate" })
}

/** Fetches one page and saves its unknown Matches (raw + derived). Returns the page and which ids were already known. */
async function savePage(db: Database, henrik: HenrikClient, player: typeof players.$inferSelect, start: number, now: () => number, progress: { page: number; matchesSaved: number }) {
  const fetchedMatches = await henrik.getMatches(player.region, player.puuid, { size: PAGE_SIZE, start })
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
  return { fetchedMatches, matchIds, knownIds }
}

/**
 * Looks up the player's in-game card once a day. It is decoration: any failure but a rejected key only warns and waits a day.
 * ponytail: looks up by Riot ID (the confirmed endpoint), so a renamed player keeps the old card; use a by-puuid lookup once it is recorded.
 */
async function refreshPlayerCard(db: Database, henrik: HenrikClient, player: typeof players.$inferSelect, now: () => number) {
  if (player.cardCheckedAt !== null && now() - player.cardCheckedAt < CARD_REFRESH_MS) return
  const [name, tag] = player.riotId.split("#")
  let cardId: string | undefined
  try {
    const account = await henrik.getAccount(name, tag)
    if (account.puuid === player.puuid) cardId = account.card?.id // someone else may have taken an old Riot ID
  } catch (error) {
    if (error instanceof HenrikMissingApiKeyError) throw error // withPlayerKey moves on to the next key
    console.warn(`[worker] could not refresh the player card of ${player.riotId}:`, error instanceof Error ? error.message : error)
  }
  db.update(players).set({ ...(cardId && { cardId }), cardCheckedAt: now() }).where(eq(players.puuid, player.puuid)).run()
}

/** Syncs one player: pages matches until a page holds only known Matches, then appends MMR rows and refreshes the player card when due. */
async function syncPlayer(db: Database, henrik: HenrikClient, player: typeof players.$inferSelect, jobId: number, now: () => number, progress: { page: number; matchesSaved: number }) {
  for (let page = 0; page < MAX_SYNC_PAGES; page++) {
    const { fetchedMatches, matchIds, knownIds } = await savePage(db, henrik, player, page * PAGE_SIZE, now, progress)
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
    // Matches are normalized before RR rows exist; re-evaluate the Remake flag now that this one does.
    refreshRemakeFlag(db, entry.match_id)
  }
  await refreshPlayerCard(db, henrik, player, now)
}

/** Runs one claimed sync job over its player (or every active player). Ends done or failed, never left running. */
export async function runSyncJob(db: Database, source: HenrikClient | KeyPool, jobId: number, now: () => number = Date.now) {
  const pool = asKeyPool(source)
  const job = db.select().from(syncJobs).where(eq(syncJobs.id, jobId)).get()!
  const progress = { page: 0, matchesSaved: 0 }
  try {
    // A Squad's Sync covers that Squad's active players.
    const activeInSquad = job.squadId == null ? null : db.select({ puuid: squadPlayers.puuid }).from(squadPlayers)
      .where(and(eq(squadPlayers.squadId, job.squadId), eq(squadPlayers.status, "active"))).all().map((row) => row.puuid)
    const targets = db.select().from(players)
      .where(job.puuid ? and(eq(players.puuid, job.puuid), eq(players.status, "active")) : eq(players.status, "active")).all()
      .filter((player) => !activeInSquad || activeInSquad.includes(player.puuid))
    for (const player of targets) {
      // No valid key covers the player: skipped (their Squads show "paused"); the next Sync tries again.
      const synced = await withPlayerKey(db, pool, player.puuid, jobId, (client) => syncPlayer(db, client, player, jobId, now, progress))
      if (!synced) console.warn(`[worker] no valid API Key for ${player.riotId}, skipped`)
    }
    db.update(syncJobs).set({ status: "done", progress, finishedAt: now() }).where(eq(syncJobs.id, jobId)).run()
  } catch (error) {
    db.update(syncJobs)
      .set({ status: "failed", error: error instanceof Error ? error.message : String(error), finishedAt: now() })
      .where(eq(syncJobs.id, jobId))
      .run()
  }
}

/**
 * Runs one claimed backfill job: fetches one page of older Matches at the saved cursor, saves the cursor and
 * re-queues itself; an empty page sets the done time. On error the job fails with the cursor kept.
 * ponytail: cursor is an offset; Matches played mid-Backfill shift pages, but repeats are skipped as known.
 */
export async function runBackfillJob(db: Database, source: HenrikClient | KeyPool, jobId: number, now: () => number = Date.now) {
  const pool = asKeyPool(source)
  const job = db.select().from(syncJobs).where(eq(syncJobs.id, jobId)).get()!
  const progress = { page: 0, matchesSaved: job.progress?.matchesSaved ?? 0 }
  try {
    const player = db.select().from(players).where(eq(players.puuid, job.puuid ?? "")).get()
    if (!player) throw new Error("backfill job has no player")
    if (player.status !== "active") {
      // Removed since queuing: end the job without any API call.
      db.update(syncJobs).set({ status: "done", progress, finishedAt: now() }).where(eq(syncJobs.id, jobId)).run()
      return
    }
    let start = player.backfillCursor ?? 0
    progress.page = start / PAGE_SIZE
    const paged = await withPlayerKey(db, pool, player.puuid, jobId, (client) => savePage(db, client, player, start, now, progress))
    if (!paged) {
      // No valid key covers the player: end without a done time, so the interval queues the Backfill again once a key works.
      db.update(syncJobs).set({ status: "done", progress, finishedAt: now() }).where(eq(syncJobs.id, jobId)).run()
      return
    }
    const { fetchedMatches } = paged.value
    if (fetchedMatches.length) {
      // Yield after one page: back to pending (same row, so still one open job) so a pending Sync can run between pages.
      // Terminates: the cursor grows each claim until the API returns an empty page.
      start += PAGE_SIZE
      db.update(players).set({ backfillCursor: start }).where(eq(players.puuid, player.puuid)).run()
      db.update(syncJobs).set({ status: "pending", progress: { ...progress } }).where(eq(syncJobs.id, jobId)).run()
      return
    }
    db.update(players).set({ backfillDoneAt: now() }).where(eq(players.puuid, player.puuid)).run()
    db.update(syncJobs).set({ status: "done", progress, finishedAt: now() }).where(eq(syncJobs.id, jobId)).run()
    // Q4, observation only: how deep the API served before running dry.
    console.log(`[worker] backfill depth for ${player.riotId}: ${start} Matches paged, ${progress.matchesSaved} saved`)
  } catch (error) {
    db.update(syncJobs)
      .set({ status: "failed", error: error instanceof Error ? error.message : String(error), finishedAt: now() })
      .where(eq(syncJobs.id, jobId))
      .run()
  }
}

/** Claims a pending job (set running) and runs it: Syncs first, then purges (by kind desc: verify_key, sync, remove_player, purge, backfill, add_player), oldest first within a kind. Returns false when none is pending. */
export async function processNextJob(db: Database, source: HenrikClient | KeyPool, now: () => number = Date.now) {
  const henrik = asKeyPool(source)
  const pending = db.select({ id: syncJobs.id, kind: syncJobs.kind }).from(syncJobs)
    .where(and(inArray(syncJobs.kind, ["sync", "backfill", "purge", "add_player", "remove_player", "verify_key", "delete_squad"]), eq(syncJobs.status, "pending"))).orderBy(desc(syncJobs.kind), asc(syncJobs.createdAt), asc(syncJobs.id)).get()
  if (!pending) return false
  db.update(syncJobs).set({ status: "running" }).where(eq(syncJobs.id, pending.id)).run()
  if (pending.kind === "purge") runPurgeJob(db, pending.id, now)
  else if (pending.kind === "verify_key") await runVerifyKeyJob(db, henrik, pending.id, now)
  else if (pending.kind === "add_player" || pending.kind === "remove_player" || pending.kind === "delete_squad") await runPlayerJob(db, henrik, pending.id, now)
  else await (pending.kind === "backfill" ? runBackfillJob : runSyncJob)(db, henrik, pending.id, now)
  return true
}

/**
 * Worker loop: polls for jobs every 2 s and queues a Sync at start and every 15 min. Jobs run one at a time.
 * Rows left "running" by a crashed worker are failed first so they do not block queuing.
 * A backfill left "running" is reset to pending so it resumes at its saved cursor. Due purges are queued at start and every interval.
 */
export function startWorkerLoop(db: Database, source: HenrikClient | KeyPool, options: { pollMs?: number; intervalMs?: number; now?: () => number; refreshContent?: () => Promise<unknown> } = {}) {
  const henrik = asKeyPool(source)
  const { pollMs = JOB_POLL_MS, intervalMs = SYNC_INTERVAL_MS, now = Date.now, refreshContent } = options
  db.update(syncJobs).set({ status: "failed", error: "worker restarted", finishedAt: now() })
    .where(and(eq(syncJobs.kind, "sync"), eq(syncJobs.status, "running"))).run()
  // Backfill resumes at its cursor; player jobs are idempotent (re-running add/remove converges), so they re-run.
  db.update(syncJobs).set({ status: "pending" }).where(and(inArray(syncJobs.kind, ["backfill", "add_player", "remove_player", "verify_key", "delete_squad"]), eq(syncJobs.status, "running"))).run()
  enqueueSyncIfIdle(db, now)
  enqueuePurgesDue(db, now)
  enqueueVerifyForCheckingKeys(db, now)
  // Content refresh is a cheap game_version check; a failed fetch keeps the old cache and retries next interval.
  const runContentRefresh = () => void refreshContent?.().catch((error) => console.error("[worker] content refresh error:", error instanceof Error ? error.message : error))
  runContentRefresh()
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
  const syncTimer = setInterval(() => {
    enqueueSyncIfIdle(db, now)
    enqueuePurgesDue(db, now)
    enqueueVerifyForCheckingKeys(db, now) // a check cut short by an outage is retried
    runContentRefresh()
    // Retries a failed Backfill without a restart.
    for (const player of db.select({ puuid: players.puuid }).from(players).where(eq(players.status, "active")).all()) enqueueBackfillIfNeeded(db, player.puuid, now)
  }, intervalMs)
  return () => {
    clearInterval(pollTimer)
    clearInterval(syncTimer)
  }
}
