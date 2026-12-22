import { and, asc, count, eq, sql } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { accounts, players, squadMembers, squadPlayers, squads, users } from "./schema"
import type { SquadRole } from "./squads"

type Db = ReturnType<typeof openDatabase>["db"]

export type AccountSquad = {
  squadId: number
  slug: string
  name: string
  role: SquadRole
  linkedPuuid: string | null
  joinedAt: number
  memberCount: number
  trackedPlayers: { puuid: string; riotId: string }[]
}

/**
 * The User's Squads for the Account page and the Squad switcher, oldest membership first. A Squad being deleted has lost its members
 * at once (queueDeleteSquad), so it never appears.
 */
export function listAccountSquads(db: Db, userId: string): AccountSquad[] {
  const memberships = db.select({ squadId: squads.id, slug: squads.slug, name: squads.name, role: squadMembers.role, linkedPuuid: squadMembers.linkedPuuid, joinedAt: squadMembers.joinedAt }).from(squadMembers)
    .innerJoin(squads, eq(squads.id, squadMembers.squadId)).where(eq(squadMembers.userId, userId))
    .orderBy(asc(squadMembers.joinedAt), asc(squads.id)).all()
  return memberships.map((membership) => ({
    ...membership,
    memberCount: db.select({ total: count() }).from(squadMembers).where(eq(squadMembers.squadId, membership.squadId)).get()?.total ?? 0,
    trackedPlayers: db.select({ puuid: squadPlayers.puuid, riotId: players.riotId }).from(squadPlayers)
      .innerJoin(players, eq(players.puuid, squadPlayers.puuid))
      .where(and(eq(squadPlayers.squadId, membership.squadId), eq(squadPlayers.status, "active"))).orderBy(sql`lower(${players.riotId})`).all(),
  }))
}

export type AccountResult = { ok: true } | { ok: false; error: string }

/** Sets (or, with null, clears) the User's Linked Player in this Squad. Only an active Tracked Player of the Squad is accepted. Touches only the User's own row. */
export function setLinkedPlayer(db: Db, squadId: number, userId: string, puuid: string | null): AccountResult {
  if (puuid !== null) {
    const tracked = db.select({ puuid: squadPlayers.puuid }).from(squadPlayers)
      .where(and(eq(squadPlayers.squadId, squadId), eq(squadPlayers.puuid, puuid), eq(squadPlayers.status, "active"))).get()
    if (!tracked) return { ok: false, error: "Pick a player tracked by this Squad" }
  }
  db.update(squadMembers).set({ linkedPuuid: puuid }).where(and(eq(squadMembers.squadId, squadId), eq(squadMembers.userId, userId))).run()
  return { ok: true }
}

/** A Member leaves: the membership row (and with it the Linked Player) goes. The Owner is blocked. */
export function leaveSquad(db: Db, squadId: number, userId: string): AccountResult {
  const removed = db.delete(squadMembers).where(and(eq(squadMembers.squadId, squadId), eq(squadMembers.userId, userId), eq(squadMembers.role, "member"))).run().changes > 0
  return removed ? { ok: true } : { ok: false, error: "Transfer ownership or delete the Squad before leaving it" }
}

/**
 * Deletes the User; the foreign keys cascade to their sessions (every device signs out), OAuth accounts and memberships. Blocked while
 * they own a Squad, including one still queued for deletion (its row, and so its owner, lives until the worker drops it).
 */
export function deleteAccount(db: Db, userId: string): AccountResult {
  return db.transaction((transaction) => {
    const owned = transaction.select({ role: squadMembers.role }).from(squads)
      .leftJoin(squadMembers, and(eq(squadMembers.squadId, squads.id), eq(squadMembers.userId, userId)))
      .where(eq(squads.ownerUserId, userId)).all()
    if (owned.length > 0) {
      return { ok: false as const, error: owned.some((squad) => squad.role === "owner")
        ? "Transfer ownership or delete your Squads before deleting your account"
        : "A Squad of yours is still being deleted; try again in a moment" }
    }
    transaction.delete(users).where(eq(users.id, userId)).run()
    return { ok: true as const }
  }, { behavior: "immediate" })
}

/** Sign-in providers of the User ("discord", "google"), for the Account identity card. */
export function listSignInProviders(db: Db, userId: string): string[] {
  return db.selectDistinct({ providerId: accounts.providerId }).from(accounts).where(eq(accounts.userId, userId)).orderBy(asc(accounts.providerId)).all().map((account) => account.providerId)
}
