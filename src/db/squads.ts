import { and, asc, eq, isNull } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { players, squadMembers, squadPlayers, squads } from "./schema"

type Db = ReturnType<typeof openDatabase>["db"]

export type SquadRole = "owner" | "member"
export type SquadAccess = { squadId: number; slug: string; name: string; role: SquadRole }

/** The Squad the legacy single-squad data was migrated into (ADR-007). */
export const LEGACY_SQUAD_SLUG = "squad"

/** The one access check: the Squad and the User's role in it, or null for a non-member or an unknown slug (callers answer not-found for both). */
export function getSquadAccess(db: Db, userId: string, slug: string): SquadAccess | null {
  return db.select({ squadId: squads.id, slug: squads.slug, name: squads.name, role: squadMembers.role }).from(squadMembers)
    .innerJoin(squads, eq(squads.id, squadMembers.squadId))
    .where(and(eq(squadMembers.userId, userId), eq(squads.slug, slug))).get() ?? null
}

/** Every Squad the User is a member of, oldest membership first (for the `/` picker). */
export function listUserSquads(db: Db, userId: string): SquadAccess[] {
  return db.select({ squadId: squads.id, slug: squads.slug, name: squads.name, role: squadMembers.role }).from(squadMembers)
    .innerJoin(squads, eq(squads.id, squadMembers.squadId))
    .where(eq(squadMembers.userId, userId)).orderBy(asc(squadMembers.joinedAt), asc(squads.id)).all()
}

/** PUUIDs of the Squad's active Tracked Players: the set pages pass to the stats queries. */
export function getSquadTrackedPuuids(db: Db, squadId: number): string[] {
  return db.select({ puuid: squadPlayers.puuid }).from(squadPlayers)
    .where(and(eq(squadPlayers.squadId, squadId), eq(squadPlayers.status, "active"))).all().map((row) => row.puuid)
}

/** The PUUID of the User's Linked Player in this Squad, or null (no Member row, or none linked). */
export function getLinkedPlayer(db: Db, squadId: number, userId: string): string | null {
  return db.select({ linkedPuuid: squadMembers.linkedPuuid }).from(squadMembers)
    .where(and(eq(squadMembers.squadId, squadId), eq(squadMembers.userId, userId))).get()?.linkedPuuid ?? null
}

/**
 * Operator claim (ADR-007): makes the User Owner of the first unowned Squad (the migrated one) and links them to the old Admin
 * player. A no-op once no unowned Squad is left; one transaction. Returns whether it claimed.
 */
export function claimUnownedSquad(db: Db, userId: string, now: number = Date.now()): boolean {
  // Cheap read first: no write lock on the common path. The transaction re-checks, so a concurrent claim stays race-safe.
  if (!db.select({ id: squads.id }).from(squads).where(isNull(squads.ownerUserId)).limit(1).get()) return false
  return db.transaction((transaction) => {
    const unowned = transaction.select({ id: squads.id }).from(squads).where(isNull(squads.ownerUserId)).orderBy(asc(squads.id)).get()
    if (!unowned) return false
    const legacyAdmin = transaction.select({ puuid: players.puuid }).from(players)
      .innerJoin(squadPlayers, and(eq(squadPlayers.puuid, players.puuid), eq(squadPlayers.squadId, unowned.id)))
      .where(eq(players.isAdmin, true)).get()
    transaction.update(squads).set({ ownerUserId: userId }).where(eq(squads.id, unowned.id)).run()
    transaction.insert(squadMembers).values({ squadId: unowned.id, userId, role: "owner", linkedPuuid: legacyAdmin?.puuid ?? null, joinedAt: now })
      .onConflictDoUpdate({ target: [squadMembers.squadId, squadMembers.userId], set: { role: "owner", linkedPuuid: legacyAdmin?.puuid ?? null } }).run()
    return true
  }, { behavior: "immediate" })
}

/** Claims the unowned Squad only when the User's email is the Operator's (case-insensitive). */
export function claimUnownedSquadIfOperator(db: Db, user: { id: string; email: string }, operatorEmail: string): boolean {
  return user.email.toLowerCase() === operatorEmail.toLowerCase() && claimUnownedSquad(db, user.id)
}
