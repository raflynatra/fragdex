import { and, asc, eq, inArray } from "drizzle-orm"
import { players, squadApiKeys, squadPlayers, syncJobs } from "@/db/schema"
import { HenrikMissingApiKeyError, HenrikNotFoundError } from "@/lib/henrikdev/errors"
import { asKeyPool, setKeyStatus, type KeyPool } from "./key-pool"
import type { HenrikClient } from "@/lib/henrikdev/client"
import type { Database } from "./normalize/raw-store"

// Used when the Squad has no Tracked Player yet. It need not exist: HenrikDev checks the key before the lookup, so a 404 still proves the key works.
const FALLBACK_ACCOUNT = { name: "Fragdex", tag: "0000" }

/**
 * Runs one claimed verify_key job: one account lookup with the Squad's key, then the key is valid (accepted; an unknown account
 * counts) or invalid with the reason (401/403). Any other failure (outage, shape change) leaves it "checking" with the reason,
 * fails the job, and the interval queues another check. Never reads or records the key itself.
 */
export async function runVerifyKeyJob(db: Database, source: HenrikClient | KeyPool, jobId: number, now: () => number = Date.now) {
  const job = db.select().from(syncJobs).where(eq(syncJobs.id, jobId)).get()!
  const finish = (status: "done" | "failed", error: string | null = null) =>
    db.update(syncJobs).set({ status, error, finishedAt: now() }).where(eq(syncJobs.id, jobId)).run()
  // The key this check began with: a replacement saved meanwhile queues its own check and is never touched by this result.
  const keyRow = job.squadId == null ? undefined : db.select({ ciphertext: squadApiKeys.ciphertext }).from(squadApiKeys).where(eq(squadApiKeys.squadId, job.squadId)).get()
  try {
    if (job.squadId == null) throw new Error("verify_key job has no Squad")
    const keyed = asKeyPool(source).forSquad(job.squadId, ["checking", "valid", "invalid"])
    if (!keyRow || !keyed) return finish("done") // removed since queuing, or unreadable (already marked invalid)
    db.update(syncJobs).set({ keySquadId: job.squadId }).where(eq(syncJobs.id, jobId)).run()
    const tracked = db.select({ riotId: players.riotId }).from(squadPlayers).innerJoin(players, eq(players.puuid, squadPlayers.puuid))
      .where(and(eq(squadPlayers.squadId, job.squadId), eq(squadPlayers.status, "active"))).orderBy(asc(squadPlayers.addedAt), asc(players.puuid)).get()
    const [name, tag] = tracked ? tracked.riotId.split("#") : [FALLBACK_ACCOUNT.name, FALLBACK_ACCOUNT.tag]
    try {
      await keyed.client.getAccount(name, tag)
    } catch (error) {
      if (!(error instanceof HenrikNotFoundError)) throw error
    }
    setKeyStatus(db, job.squadId, keyRow.ciphertext, "valid", null, now())
    finish("done")
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    if (error instanceof HenrikMissingApiKeyError && job.squadId != null) {
      if (keyRow) setKeyStatus(db, job.squadId, keyRow.ciphertext, "invalid", reason, now())
      return finish("done")
    }
    if (job.squadId != null && keyRow) db.update(squadApiKeys).set({ lastError: reason }).where(and(eq(squadApiKeys.squadId, job.squadId), eq(squadApiKeys.ciphertext, keyRow.ciphertext))).run()
    finish("failed", reason)
  }
}

/** Queues a verify_key for every key still "checking" with none open (first start after a migration, or a check an outage cut short). */
export function enqueueVerifyForCheckingKeys(db: Database, now: () => number = Date.now) {
  const open = new Set(db.select({ squadId: syncJobs.squadId }).from(syncJobs).where(and(eq(syncJobs.kind, "verify_key"), inArray(syncJobs.status, ["pending", "running"]))).all().map((row) => row.squadId))
  for (const { squadId } of db.select({ squadId: squadApiKeys.squadId }).from(squadApiKeys).where(eq(squadApiKeys.status, "checking")).all()) {
    if (!open.has(squadId)) db.insert(syncJobs).values({ kind: "verify_key", squadId, status: "pending", createdAt: now() }).run()
  }
}
