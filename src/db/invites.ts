import { randomBytes } from "node:crypto"
import { and, asc, eq, sql } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { squadMembers, squads, users } from "./schema"

type Db = ReturnType<typeof openDatabase>["db"]

/** A 128-bit random, URL-safe token (22 base64url characters). */
const newInviteToken = () => randomBytes(16).toString("base64url")

/** The Squad's Invite Link token, created on first need. Never log it. */
export function getOrCreateInviteToken(db: Db, squadId: number): string {
  const existing = db.select({ token: squads.inviteToken }).from(squads).where(eq(squads.id, squadId)).get()?.token
  if (existing) return existing
  const token = newInviteToken()
  // Only fills a null: a concurrent first read keeps whichever token landed first.
  db.update(squads).set({ inviteToken: token }).where(and(eq(squads.id, squadId), sql`${squads.inviteToken} is null`)).run()
  return db.select({ token: squads.inviteToken }).from(squads).where(eq(squads.id, squadId)).get()!.token!
}

/** Replaces the token: the old link stops working at once. */
export function regenerateInviteToken(db: Db, squadId: number): string {
  const token = newInviteToken()
  db.update(squads).set({ inviteToken: token }).where(eq(squads.id, squadId)).run()
  return token
}

export type JoinResult = { status: "joined" | "already-member"; slug: string } | { status: "invalid" }

/** Joins the User to the Squad whose current token this is. A revoked or unknown token joins nothing. */
export function joinByInvite(db: Db, userId: string, token: string, now: number = Date.now()): JoinResult {
  const squad = db.select({ id: squads.id, slug: squads.slug }).from(squads).where(eq(squads.inviteToken, token)).get()
  if (!squad) return { status: "invalid" }
  const inserted = db.insert(squadMembers).values({ squadId: squad.id, userId, role: "member", joinedAt: now }).onConflictDoNothing().run()
  return { status: inserted.changes > 0 ? "joined" : "already-member", slug: squad.slug }
}

export type MemberRow = { userId: string; name: string; avatar: string | null; role: "owner" | "member"; joinedAt: number; linkedPuuid: string | null }

/** The Squad's Members, Owner first, then by join date. */
export function listMembers(db: Db, squadId: number): MemberRow[] {
  return db.select({ userId: users.id, name: users.name, avatar: users.avatar, role: squadMembers.role, joinedAt: squadMembers.joinedAt, linkedPuuid: squadMembers.linkedPuuid }).from(squadMembers)
    .innerJoin(users, eq(users.id, squadMembers.userId)).where(eq(squadMembers.squadId, squadId))
    .orderBy(sql`${squadMembers.role} = 'owner' desc`, asc(squadMembers.joinedAt), asc(users.name)).all()
}

/** Removes a Member (never the Owner). Returns whether a row went. */
export function removeMember(db: Db, squadId: number, userId: string): boolean {
  return db.delete(squadMembers).where(and(eq(squadMembers.squadId, squadId), eq(squadMembers.userId, userId), eq(squadMembers.role, "member"))).run().changes > 0
}

/** Makes an existing Member the Owner and the current Owner a Member, in one transaction. Returns false (changing nothing) when the target is not a Member. */
export function transferOwnership(db: Db, squadId: number, currentOwnerId: string, newOwnerId: string): boolean {
  return db.transaction((transaction) => {
    const isOwner = transaction.select({ role: squadMembers.role }).from(squadMembers)
      .where(and(eq(squadMembers.squadId, squadId), eq(squadMembers.userId, currentOwnerId), eq(squadMembers.role, "owner"))).get()
    const isMember = transaction.select({ role: squadMembers.role }).from(squadMembers)
      .where(and(eq(squadMembers.squadId, squadId), eq(squadMembers.userId, newOwnerId), eq(squadMembers.role, "member"))).get()
    if (!isOwner || !isMember) return false
    transaction.update(squadMembers).set({ role: "member" }).where(and(eq(squadMembers.squadId, squadId), eq(squadMembers.userId, currentOwnerId))).run()
    transaction.update(squadMembers).set({ role: "owner" }).where(and(eq(squadMembers.squadId, squadId), eq(squadMembers.userId, newOwnerId))).run()
    transaction.update(squads).set({ ownerUserId: newOwnerId }).where(eq(squads.id, squadId)).run()
    return true
  }, { behavior: "immediate" })
}

/** The Squad's name for a current token, or null (revoked or unknown). The only thing a signed-out visitor may learn from an Invite Link. */
export function getSquadNameByInviteToken(db: Db, token: string): string | null {
  return db.select({ name: squads.name }).from(squads).where(eq(squads.inviteToken, token)).get()?.name ?? null
}
