import { and, asc, eq, isNull, ne } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { playerInvites, players, squadApiKeys, squadMembers, squadPlayers, squads, syncJobs, users } from "./schema"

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

/** The PUUID of the User's Linked Player in this Squad, or null (no Member row, none linked, or the player is removed: the link waits for an Undo). */
export function getLinkedPlayer(db: Db, squadId: number, userId: string): string | null {
  return db.select({ linkedPuuid: squadMembers.linkedPuuid }).from(squadMembers)
    .innerJoin(squadPlayers, and(eq(squadPlayers.squadId, squadMembers.squadId), eq(squadPlayers.puuid, squadMembers.linkedPuuid), eq(squadPlayers.status, "active")))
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
    const isTaken = legacyAdmin !== undefined && transaction.select({ userId: squadMembers.userId }).from(squadMembers)
      .where(and(eq(squadMembers.squadId, unowned.id), eq(squadMembers.linkedPuuid, legacyAdmin.puuid), ne(squadMembers.userId, userId))).get() !== undefined
    const link = legacyAdmin && !isTaken ? { linkedPuuid: legacyAdmin.puuid } : {} // someone else's link stays theirs
    transaction.update(squads).set({ ownerUserId: userId }).where(eq(squads.id, unowned.id)).run()
    transaction.insert(squadMembers).values({ squadId: unowned.id, userId, role: "owner", ...link, joinedAt: now })
      .onConflictDoUpdate({ target: [squadMembers.squadId, squadMembers.userId], set: { role: "owner", ...link } }).run()
    if (link.linkedPuuid) transaction.delete(playerInvites).where(and(eq(playerInvites.squadId, unowned.id), eq(playerInvites.puuid, link.linkedPuuid))).run() // a linked player has no personal link
    return true
  }, { behavior: "immediate" })
}

/** The Operator is the User whose email is OPERATOR_EMAIL (case-insensitive). */
export function isOperator(user: { email: string }, operatorEmail: string): boolean {
  return user.email.toLowerCase() === operatorEmail.toLowerCase()
}

/** Creators (who may create Squads) are the Operator plus every User the Operator granted `can_create_squads`. */
export function canCreateSquads(user: { email: string; canCreateSquads: boolean }, operatorEmail: string): boolean {
  return user.canCreateSquads || isOperator(user, operatorEmail)
}

/** Claims the unowned Squad only when the User's email is the Operator's (case-insensitive). */
export function claimUnownedSquadIfOperator(db: Db, user: { id: string; email: string }, operatorEmail: string): boolean {
  return isOperator(user, operatorEmail) && claimUnownedSquad(db, user.id)
}

// Slugs that would read as an app route or a Squad sub-page.
const RESERVED_SLUGS = new Set(["admin", "api", "s", "sign-in", "players", "settings", "new", "join", "invite", "invites", "compare", "squad", "m", "p"])
export const MAX_SQUAD_NAME_LENGTH = 50
export const MAX_SLUG_LENGTH = 40

/** Lowercase ASCII words joined by hyphens; accents are folded, anything else dropped. Never empty ("squad" fallback). */
export function slugifySquadName(name: string): string {
  const slug = name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, MAX_SLUG_LENGTH).replace(/-+$/g, "")
  return slug || "squad"
}

/** The slug for a new Squad: the name's slug, with `-2`, `-3`... on a collision or a reserved word. */
export function uniqueSquadSlug(db: Db, name: string): string {
  const base = slugifySquadName(name)
  const taken = (slug: string) => RESERVED_SLUGS.has(slug) || db.select({ id: squads.id }).from(squads).where(eq(squads.slug, slug)).get() !== undefined
  if (!taken(base)) return base
  for (let suffix = 2; ; suffix++) {
    const candidate = `${base}-${suffix}`
    if (!taken(candidate)) return candidate
  }
}

/** Creates a Squad with the User as Owner (squad row and owner membership in one transaction). Returns the slug. */
export function createSquad(db: Db, userId: string, name: string, now: number = Date.now()): string {
  return db.transaction((transaction) => {
    const slug = uniqueSquadSlug(transaction as unknown as Db, name) // inside the immediate transaction, so a concurrent create can't take the slug
    const created = transaction.insert(squads).values({ name, slug, ownerUserId: userId, createdAt: now }).returning({ id: squads.id }).get()
    transaction.insert(squadMembers).values({ squadId: created.id, userId, role: "owner", joinedAt: now }).run()
    return slug
  }, { behavior: "immediate" })
}

export type ChangeSlugResult = { ok: true; slug: string } | { ok: false; error: string }

/** Sets a new slug if it has the generated format (lowercase words joined by hyphens) and is neither reserved nor taken. The old slug stops resolving. */
export function changeSquadSlug(db: Db, squadId: number, rawSlug: string): ChangeSlugResult {
  const slug = rawSlug.trim()
  if (!slug || slugifySquadName(slug) !== slug) return { ok: false, error: `Use lowercase letters, numbers and single hyphens, up to ${MAX_SLUG_LENGTH} characters` }
  return db.transaction((transaction) => {
    const holder = transaction.select({ id: squads.id }).from(squads).where(eq(squads.slug, slug)).get()
    if (holder?.id === squadId) return { ok: true as const, slug } // unchanged
    if (holder || RESERVED_SLUGS.has(slug)) return { ok: false as const, error: "That URL is already taken" }
    transaction.update(squads).set({ slug }).where(eq(squads.id, squadId)).run()
    return { ok: true as const, slug }
  }, { behavior: "immediate" })
}

/**
 * Deleting a Squad (ADR-003/007): the web app removes access at once (members, API Key, invite) and queues a delete_squad job; the
 * worker, which owns players and squad_players, applies the Removal rule to the Squad's players and then drops the Squad row.
 */
export function queueDeleteSquad(db: Db, squadId: number, now: number = Date.now()) {
  db.transaction((transaction) => {
    transaction.delete(squadMembers).where(eq(squadMembers.squadId, squadId)).run()
    transaction.delete(squadApiKeys).where(eq(squadApiKeys.squadId, squadId)).run()
    transaction.update(squads).set({ inviteToken: null }).where(eq(squads.id, squadId)).run()
    transaction.delete(playerInvites).where(eq(playerInvites.squadId, squadId)).run()
    transaction.insert(syncJobs).values({ kind: "delete_squad", squadId, status: "pending", createdAt: now }).run()
  })
}

export type AdminUser = { id: string; name: string; email: string; canCreateSquads: boolean; squads: { name: string; slug: string; role: SquadRole }[] }

/** Every User with the Squads they belong to (for the Operator's admin page), oldest User first. */
export function listUsersWithSquads(db: Db): AdminUser[] {
  const memberships = db.select({ userId: squadMembers.userId, name: squads.name, slug: squads.slug, role: squadMembers.role }).from(squadMembers)
    .innerJoin(squads, eq(squads.id, squadMembers.squadId)).orderBy(asc(squadMembers.joinedAt), asc(squads.id)).all()
  return db.select().from(users).orderBy(asc(users.createdAt), asc(users.id)).all().map((user) => ({
    id: user.id, name: user.name, email: user.email, canCreateSquads: user.canCreateSquads,
    squads: memberships.filter((membership) => membership.userId === user.id).map(({ name, slug, role }) => ({ name, slug, role })),
  }))
}

/** Grants or revokes "can create Squads". Returns whether the User exists. */
export function setCanCreateSquads(db: Db, userId: string, allowed: boolean): boolean {
  return db.update(users).set({ canCreateSquads: allowed }).where(eq(users.id, userId)).run().changes > 0
}

/** One User row (for the Creator check), or null. */
export function getUser(db: Db, userId: string) {
  return db.select().from(users).where(eq(users.id, userId)).get() ?? null
}
