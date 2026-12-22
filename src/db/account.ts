import { and, asc, count, eq, sql } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { accounts, playerInvites, players, squadMembers, squadPlayers, squads, users } from "./schema"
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
    trackedPlayers: listActivePlayers(db, membership.squadId),
  }))
}

export type AccountResult = { ok: true } | { ok: false; error: string }

/** The Squad's active Tracked Players by Riot ID. */
export function listActivePlayers(db: Db, squadId: number): { puuid: string; riotId: string }[] {
  return db.select({ puuid: squadPlayers.puuid, riotId: players.riotId }).from(squadPlayers)
    .innerJoin(players, eq(players.puuid, squadPlayers.puuid))
    .where(and(eq(squadPlayers.squadId, squadId), eq(squadPlayers.status, "active"))).orderBy(sql`lower(${players.riotId})`).all()
}

const isUniqueViolation = (error: unknown): boolean =>
  error instanceof Error && ((error as Error & { code?: string }).code === "SQLITE_CONSTRAINT_UNIQUE" || isUniqueViolation(error.cause))

/**
 * Sets (or, with null, clears) the Linked Player of one person in this Squad; the Owner does this (the action checks). Only a person
 * of the Squad and one of its active Tracked Players are accepted. The unique index decides who gets a player. Linking deletes the
 * player's unused personal Invite Link (#240), so none exists for a linked player and none can revive after an unlink.
 */
export function setLinkedPlayer(db: Db, squadId: number, userId: string, puuid: string | null): AccountResult {
  const noSuchPerson: AccountResult = { ok: false, error: "That person is no longer in this Squad" }
  if (typeof userId !== "string") return noSuchPerson // a server action argument can be anything
  if (puuid !== null && !listActivePlayers(db, squadId).some((trackedPlayer) => trackedPlayer.puuid === puuid)) return { ok: false, error: "Pick a player tracked by this Squad" }
  try {
    return db.transaction((transaction): AccountResult => {
      const changed = transaction.update(squadMembers).set({ linkedPuuid: puuid }).where(and(eq(squadMembers.squadId, squadId), eq(squadMembers.userId, userId))).run().changes
      if (changed === 0) return noSuchPerson
      if (puuid !== null) transaction.delete(playerInvites).where(and(eq(playerInvites.squadId, squadId), eq(playerInvites.puuid, puuid))).run()
      return { ok: true }
    }, { behavior: "immediate" })
  } catch (error) {
    if (!isUniqueViolation(error)) throw error
    return { ok: false, error: "Someone else is already linked to that player. Unlink them first or pick another one" }
  }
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
