import { and, eq, inArray } from "drizzle-orm"
import { encryptApiKey } from "@/lib/api-key-crypto"
import type { openDatabase } from "./connection"
import { squadApiKeys, squadPlayers, syncJobs } from "./schema"

type Db = ReturnType<typeof openDatabase>["db"]

export type ApiKeyStatus = "checking" | "valid" | "invalid"
export type SquadApiKeyView = { last4: string; status: ApiKeyStatus; lastError: string | null; checkedAt: number | null }

/** What the Owner's Settings may show: the last four characters and the check result. Never selects the ciphertext, iv or tag. Null when the Squad has no key. */
export function getSquadApiKeyView(db: Db, squadId: number): SquadApiKeyView | null {
  return db.select({ last4: squadApiKeys.last4, status: squadApiKeys.status, lastError: squadApiKeys.lastError, checkedAt: squadApiKeys.checkedAt })
    .from(squadApiKeys).where(eq(squadApiKeys.squadId, squadId)).get() ?? null
}

/** Whether the Squad's own key is checked and valid (adding a player needs it). */
export function hasValidApiKey(db: Db, squadId: number): boolean {
  return db.select({ status: squadApiKeys.status }).from(squadApiKeys).where(eq(squadApiKeys.squadId, squadId)).get()?.status === "valid"
}

/**
 * Syncs are paused for the Squad when no valid key covers its players: its own key is not valid and no other Squad that tracks
 * one of its players has a valid key (ADR-007). Safe to show every Member: it carries no key detail.
 */
export function isSquadSyncPaused(db: Db, squadId: number): boolean {
  const ownPuuids = db.select({ puuid: squadPlayers.puuid }).from(squadPlayers).where(and(eq(squadPlayers.squadId, squadId), eq(squadPlayers.status, "active"))).all().map((row) => row.puuid)
  const coveringSquadIds = ownPuuids.length
    ? db.select({ squadId: squadPlayers.squadId }).from(squadPlayers).where(and(inArray(squadPlayers.puuid, ownPuuids), eq(squadPlayers.status, "active"))).all().map((row) => row.squadId)
    : []
  const validKey = db.select({ squadId: squadApiKeys.squadId }).from(squadApiKeys)
    .where(and(inArray(squadApiKeys.squadId, [squadId, ...coveringSquadIds]), eq(squadApiKeys.status, "valid"))).get()
  return !validKey
}

/** Stores (or replaces) the Squad's key encrypted, as "checking", and queues the worker's verify_key job. The web app never calls HenrikDev. */
export function saveSquadApiKey(db: Db, squadId: number, plainKey: string, secret: string, nowMs: number = Date.now()): void {
  const encrypted = encryptApiKey(plainKey, secret)
  const row = { ...encrypted, last4: plainKey.slice(-4), status: "checking" as const, lastError: null, checkedAt: null }
  db.transaction((transaction) => {
    transaction.insert(squadApiKeys).values({ squadId, ...row }).onConflictDoUpdate({ target: squadApiKeys.squadId, set: row }).run()
    transaction.insert(syncJobs).values({ kind: "verify_key", squadId, status: "pending", createdAt: nowMs }).run()
  })
}

export function removeSquadApiKey(db: Db, squadId: number): void {
  db.delete(squadApiKeys).where(eq(squadApiKeys.squadId, squadId)).run()
}
