import { and, eq, inArray } from "drizzle-orm"
import { squadApiKeys, squadPlayers, syncJobs } from "@/db/schema"
import { decryptApiKey } from "@/lib/api-key-crypto"
import { createHenrikClient, type HenrikClient, type HenrikClientOptions } from "@/lib/henrikdev/client"
import { HenrikMissingApiKeyError } from "@/lib/henrikdev/errors"
import type { Database } from "./normalize/raw-store"

type KeyStatus = "checking" | "valid" | "invalid"

/** A HenrikDev client bound to one Squad's API Key (its own 30-per-60 s limiter), and whose Squad owns it. */
export type KeyedClient = { client: HenrikClient; squadId: number }

/** The worker's key pool (ADR-007): one client per Squad API Key. Only the worker decrypts keys. */
export interface KeyPool {
  /** The valid key to use for a player: among the valid keys of Squads tracking them, the fewest requests in the current window, ties to the lowest squad id. Null when none (skip the player). */
  forPlayer(puuid: string, excludedSquadIds?: ReadonlySet<number>): KeyedClient | null
  /** A Squad's own key if its status is one of `statuses` (default valid only); add_player uses the requesting Squad's key, verify_key also takes a checking one. */
  forSquad(squadId: number, statuses?: readonly KeyStatus[]): KeyedClient | null
}

/** Marks the key invalid (or valid) with the reason, only while the stored key is still the one that was used (a replaced key is not touched). */
export function setKeyStatus(db: Database, squadId: number, ciphertext: string, status: KeyStatus, lastError: string | null, now: number) {
  db.update(squadApiKeys).set({ status, lastError, checkedAt: now }).where(and(eq(squadApiKeys.squadId, squadId), eq(squadApiKeys.ciphertext, ciphertext))).run()
}

export function createKeyPool(db: Database, options: { secret: string; now?: () => number } & Pick<HenrikClientOptions, "fetchImpl" | "sleep">): KeyPool {
  const now = options.now ?? Date.now
  const clients = new Map<number, { ciphertext: string; client: HenrikClient }>() // by squad; rebuilt when the key is replaced

  function clientFor(row: typeof squadApiKeys.$inferSelect): KeyedClient | null {
    const cached = clients.get(row.squadId)
    if (cached?.ciphertext === row.ciphertext) return { client: cached.client, squadId: row.squadId }
    let plainKey: string
    try {
      plainKey = decryptApiKey(row, options.secret)
    } catch {
      setKeyStatus(db, row.squadId, row.ciphertext, "invalid", "The saved API Key could not be read. Save it again.", now())
      return null
    }
    const client = createHenrikClient({ apiKey: () => plainKey, fetchImpl: options.fetchImpl, sleep: options.sleep, now })
    // A rejected key (401/403) is marked invalid wherever it happens; callers then move on to another key.
    const guard = <Args extends unknown[], Result>(call: (...args: Args) => Promise<Result>) => async (...args: Args) => {
      try {
        return await call(...args)
      } catch (error) {
        if (error instanceof HenrikMissingApiKeyError) setKeyStatus(db, row.squadId, row.ciphertext, "invalid", error.message, now())
        throw error
      }
    }
    const guarded: HenrikClient = { ...client, getAccount: guard(client.getAccount), getMatches: guard(client.getMatches), getMmrHistory: guard(client.getMmrHistory) }
    clients.set(row.squadId, { ciphertext: row.ciphertext, client: guarded })
    return { client: guarded, squadId: row.squadId }
  }

  return {
    forPlayer(puuid, excludedSquadIds = new Set()) {
      const rows = db.select({ key: squadApiKeys }).from(squadApiKeys)
        .innerJoin(squadPlayers, eq(squadPlayers.squadId, squadApiKeys.squadId))
        .where(and(eq(squadPlayers.puuid, puuid), eq(squadPlayers.status, "active"), eq(squadApiKeys.status, "valid"))).all()
        .map((row) => row.key).filter((key) => !excludedSquadIds.has(key.squadId))
      const candidates = rows.map(clientFor).filter((keyed): keyed is KeyedClient => keyed !== null)
      candidates.sort((first, second) => first.client.requestsInWindow() - second.client.requestsInWindow() || first.squadId - second.squadId)
      return candidates[0] ?? null
    },
    forSquad(squadId, statuses = ["valid"]) {
      const row = db.select().from(squadApiKeys).where(and(eq(squadApiKeys.squadId, squadId), inArray(squadApiKeys.status, [...statuses]))).get()
      return row ? clientFor(row) : null
    },
  }
}

/** Callers hand over either a pool or one plain client (tests, single-key use); a plain client serves every player and Squad as squad 0. */
export function asKeyPool(source: HenrikClient | KeyPool): KeyPool {
  if ("forPlayer" in source) return source
  const keyed = { client: source, squadId: 0 }
  return { forPlayer: (_puuid, excludedSquadIds) => (excludedSquadIds?.has(0) ? null : keyed), forSquad: () => keyed }
}

/**
 * Runs `run` with the key chosen for the player. When that key is rejected (401/403, already marked invalid) it moves on to the next
 * valid key. Returns null when no valid key covers the player (they are skipped). Records the key used on the job row.
 */
export async function withPlayerKey<Result>(db: Database, pool: KeyPool, puuid: string, jobId: number, run: (client: HenrikClient) => Promise<Result>) {
  const rejectedSquadIds = new Set<number>()
  for (;;) {
    const keyed = pool.forPlayer(puuid, rejectedSquadIds)
    if (!keyed) return null
    try {
      const value = await run(keyed.client)
      db.update(syncJobs).set({ keySquadId: keyed.squadId }).where(eq(syncJobs.id, jobId)).run()
      return { value }
    } catch (error) {
      if (!(error instanceof HenrikMissingApiKeyError)) throw error
      rejectedSquadIds.add(keyed.squadId)
    }
  }
}
