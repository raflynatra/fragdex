import { and, count, desc, eq, gte, isNotNull, max, sql } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { squadApiKeys, squadMembers, squadPlayers, squads, syncJobs, users } from "./schema"
import type { ApiKeyStatus } from "./squad-api-keys"
import type { AttentionFailedJob } from "@/lib/admin-attention"

type Db = ReturnType<typeof openDatabase>["db"]

const DAY_MS = 24 * 60 * 60 * 1000
export const RECENT_JOB_LIMIT = 20

/** One Squad for the Admin Squads tab. The key is only its status, reason and last 4 characters: the ciphertext columns are never selected. */
export type AdminSquad = {
  id: number
  name: string
  ownerName: string | null
  memberCount: number
  activePlayerCount: number
  key: { status: ApiKeyStatus; last4: string; lastError: string | null } | null
  createdAt: number
}

export function listAdminSquads(db: Db): AdminSquad[] {
  const memberCounts = new Map(db.select({ squadId: squadMembers.squadId, total: count() }).from(squadMembers).groupBy(squadMembers.squadId).all().map((row) => [row.squadId, row.total]))
  const playerCounts = new Map(db.select({ squadId: squadPlayers.squadId, total: count() }).from(squadPlayers).where(eq(squadPlayers.status, "active")).groupBy(squadPlayers.squadId).all().map((row) => [row.squadId, row.total]))
  const keys = new Map(db.select({ squadId: squadApiKeys.squadId, status: squadApiKeys.status, last4: squadApiKeys.last4, lastError: squadApiKeys.lastError }).from(squadApiKeys).all().map((row) => [row.squadId, row]))
  return db.select({ id: squads.id, name: squads.name, ownerName: users.name, createdAt: squads.createdAt }).from(squads)
    .leftJoin(users, eq(users.id, squads.ownerUserId)).orderBy(squads.name).all()
    .map((squad) => {
      const key = keys.get(squad.id)
      return {
        ...squad,
        memberCount: memberCounts.get(squad.id) ?? 0,
        activePlayerCount: playerCounts.get(squad.id) ?? 0,
        key: key ? { status: key.status, last4: key.last4, lastError: key.lastError } : null,
      }
    })
}

export type AdminJob = { id: number; kind: typeof syncJobs.$inferSelect["kind"]; status: typeof syncJobs.$inferSelect["status"]; squadName: string | null; at: number; error: string | null }
export type SyncHealth = { lastSyncedAt: number | null; pendingCount: number; runningCount: number; failedCount: number; doneCount: number; recentJobs: AdminJob[] }

const finishedSince = (sinceMs: number) => gte(syncJobs.finishedAt, sinceMs)

/** Jobs that failed in the last 24 h, with only the ids that attribute them to a Squad. */
export function listFailedJobs(db: Db, nowMs: number): AttentionFailedJob[] {
  return db.select({ squadId: syncJobs.squadId, keySquadId: syncJobs.keySquadId }).from(syncJobs)
    .where(and(eq(syncJobs.status, "failed"), finishedSince(nowMs - DAY_MS))).all()
}

export function getSyncHealth(db: Db, nowMs: number): SyncHealth {
  const countByStatus = (status: "pending" | "running") => db.select({ total: count() }).from(syncJobs).where(eq(syncJobs.status, status)).get()!.total
  const countCreatedLastDay = (status: "failed" | "done") => db.select({ total: count() }).from(syncJobs).where(and(eq(syncJobs.status, status), gte(syncJobs.createdAt, nowMs - DAY_MS))).get()!.total
  const lastSyncedAt = db.select({ at: max(syncJobs.finishedAt) }).from(syncJobs).where(and(eq(syncJobs.kind, "sync"), eq(syncJobs.status, "done"), isNotNull(syncJobs.finishedAt))).get()?.at ?? null
  const recentJobs = db.select({ id: syncJobs.id, kind: syncJobs.kind, status: syncJobs.status, squadName: squads.name, at: sql<number>`coalesce(${syncJobs.finishedAt}, ${syncJobs.createdAt})`, error: syncJobs.error })
    .from(syncJobs).leftJoin(squads, eq(squads.id, syncJobs.squadId)).orderBy(desc(syncJobs.id)).limit(RECENT_JOB_LIMIT).all()
  return { lastSyncedAt, pendingCount: countByStatus("pending"), runningCount: countByStatus("running"), failedCount: countCreatedLastDay("failed"), doneCount: countCreatedLastDay("done"), recentJobs }
}
