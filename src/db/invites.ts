import { randomBytes } from "node:crypto"
import { and, asc, eq, sql } from "drizzle-orm"
import { listActivePlayers, type AccountResult } from "./account"
import type { openDatabase } from "./connection"
import { playerInvites, squadMembers, squadPlayers, squads, users } from "./schema"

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

/**
 * The Squad's name for a usable group or personal token, or null (used, revoked, unknown or no longer valid).
 * The only thing a signed-out visitor may learn from an Invite Link.
 */
export function getSquadNameByInviteToken(db: Db, token: string): string | null {
  const groupName = db.select({ name: squads.name }).from(squads).where(eq(squads.inviteToken, token)).get()?.name
  if (groupName) return groupName
  const invite = findPlayerInvite(db, token)
  return invite && invite.holderUserId === null ? invite.squadName : null
}

// Personal Invite Links (#240): one person, one Tracked Player, one use.

/** The active Tracked Players nobody is linked to, by Riot ID, each with its unused personal link token (or null). */
export function listInvitablePlayers(db: Db, squadId: number): { puuid: string; riotId: string; token: string | null }[] {
  const linkedPuuids = new Set(listMembers(db, squadId).map((member) => member.linkedPuuid))
  const tokensByPuuid = new Map(db.select().from(playerInvites).where(eq(playerInvites.squadId, squadId)).all().map((invite) => [invite.puuid, invite.token]))
  return listActivePlayers(db, squadId).filter((trackedPlayer) => !linkedPuuids.has(trackedPlayer.puuid))
    .map((trackedPlayer) => ({ ...trackedPlayer, token: tokensByPuuid.get(trackedPlayer.puuid) ?? null }))
}

/** Creates the player's personal link, replacing an unused one. Only for an active Tracked Player of this Squad that nobody is linked to. */
export function createPlayerInvite(db: Db, squadId: number, puuid: string, now: number = Date.now()): AccountResult {
  return db.transaction((transaction): AccountResult => {
    if (!listInvitablePlayers(transaction as unknown as Db, squadId).some((trackedPlayer) => trackedPlayer.puuid === puuid)) {
      return { ok: false, error: "Pick a Tracked Player that nobody is linked to" }
    }
    const invite = { token: newInviteToken(), createdAt: now }
    transaction.insert(playerInvites).values({ squadId, puuid, ...invite })
      .onConflictDoUpdate({ target: [playerInvites.squadId, playerInvites.puuid], set: invite }).run()
    return { ok: true }
  }, { behavior: "immediate" })
}

export function revokePlayerInvite(db: Db, squadId: number, puuid: string): AccountResult {
  const gone: AccountResult = { ok: false, error: "That link is no longer there. Reload and try again" }
  if (!listActivePlayers(db, squadId).some((trackedPlayer) => trackedPlayer.puuid === puuid)) return gone
  const removed = db.delete(playerInvites).where(and(eq(playerInvites.squadId, squadId), eq(playerInvites.puuid, puuid))).run().changes > 0
  return removed ? { ok: true } : gone
}

/** The unused link behind a token, if its player is still active in the Squad, with who (if anyone) is linked to that player. */
function findPlayerInvite(db: Db, token: string) {
  const invite = db.select({ squadId: playerInvites.squadId, puuid: playerInvites.puuid, slug: squads.slug, squadName: squads.name }).from(playerInvites)
    .innerJoin(squads, eq(squads.id, playerInvites.squadId))
    .innerJoin(squadPlayers, and(eq(squadPlayers.squadId, playerInvites.squadId), eq(squadPlayers.puuid, playerInvites.puuid), eq(squadPlayers.status, "active")))
    .where(eq(playerInvites.token, token)).get()
  if (!invite) return null
  const holder = db.select({ userId: squadMembers.userId }).from(squadMembers)
    .where(and(eq(squadMembers.squadId, invite.squadId), eq(squadMembers.linkedPuuid, invite.puuid))).get()
  return { ...invite, holderUserId: holder?.userId ?? null }
}

export type PlayerInviteState =
  | { status: "invalid" }
  | { status: "joinable" | "owner" | "linked-elsewhere" | "already-linked"; squadId: number; puuid: string; slug: string; squadName: string }

/** What opening this personal link would do for this User. Read-only: a page render (and so a prefetch) never uses a link up. */
export function readPlayerInvite(db: Db, userId: string, token: string): PlayerInviteState {
  const invite = findPlayerInvite(db, token)
  if (!invite || (invite.holderUserId !== null && invite.holderUserId !== userId)) return { status: "invalid" }
  const { holderUserId, ...target } = invite
  if (holderUserId === userId) return { status: "already-linked", ...target }
  const membership = db.select().from(squadMembers).where(and(eq(squadMembers.squadId, invite.squadId), eq(squadMembers.userId, userId))).get()
  if (membership?.role === "owner") return { status: "owner", ...target }
  // A link to a removed player counts as unlinked, as everywhere else in the app.
  const isLinkedElsewhere = listActivePlayers(db, invite.squadId).some((trackedPlayer) => trackedPlayer.puuid === membership?.linkedPuuid)
  return { status: isLinkedElsewhere ? "linked-elsewhere" : "joinable", ...target }
}

/**
 * Uses a personal link: joins the User (if needed), links the player and deletes the link, in one immediate transaction, so of two
 * people only the first gets in and the other is not joined at all. Any state but "joinable" changes nothing.
 */
export function acceptPlayerInvite(db: Db, userId: string, token: string, now: number = Date.now()): PlayerInviteState {
  return db.transaction((transaction) => {
    const state = readPlayerInvite(transaction as unknown as Db, userId, token)
    if (state.status !== "joinable") return state
    transaction.insert(squadMembers).values({ squadId: state.squadId, userId, role: "member", linkedPuuid: state.puuid, joinedAt: now })
      .onConflictDoUpdate({ target: [squadMembers.squadId, squadMembers.userId], set: { linkedPuuid: state.puuid } }).run()
    transaction.delete(playerInvites).where(and(eq(playerInvites.squadId, state.squadId), eq(playerInvites.puuid, state.puuid))).run()
    return state
  }, { behavior: "immediate" })
}
