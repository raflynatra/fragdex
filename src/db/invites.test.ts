import { eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "./connection"
import { getOrCreateInviteToken, getSquadNameByInviteToken, joinByInvite, listMembers, regenerateInviteToken, removeMember, transferOwnership } from "./invites"
import { squadMembers, squads, users } from "./schema"

const NOW = Date.parse("2026-11-20T12:00:00Z")

function seed() {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  for (const id of ["owner", "member", "joiner"]) db.insert(users).values({ id, name: id, email: `${id}@example.test`, createdAt: new Date(NOW), updatedAt: new Date(NOW) }).run()
  db.insert(squads).values([{ id: 1, name: "Alpha", slug: "alpha", ownerUserId: "owner", createdAt: NOW }, { id: 2, name: "Beta", slug: "beta", ownerUserId: "owner", createdAt: NOW }]).run()
  db.insert(squadMembers).values([{ squadId: 1, userId: "owner", role: "owner", joinedAt: NOW }, { squadId: 1, userId: "member", role: "member", joinedAt: NOW + 1 }]).run()
  return db
}
const roles = (db: ReturnType<typeof seed>) => db.select().from(squadMembers).where(eq(squadMembers.squadId, 1)).all().map((row) => `${row.userId}:${row.role}`).sort()

describe("the Invite Link token", () => {
  it("is created on first need, URL-safe, 128-bit, and kept afterwards", () => {
    const db = seed()
    const token = getOrCreateInviteToken(db, 1)
    expect(token).toMatch(/^[A-Za-z0-9_-]{22}$/)
    expect(getOrCreateInviteToken(db, 1)).toBe(token)
    expect(getOrCreateInviteToken(db, 2)).not.toBe(token)
  })
  it("regenerate replaces it", () => {
    const db = seed()
    const old = getOrCreateInviteToken(db, 1)
    const fresh = regenerateInviteToken(db, 1)
    expect(fresh).not.toBe(old)
    expect(getOrCreateInviteToken(db, 1)).toBe(fresh)
  })
})

describe("joinByInvite", () => {
  it("joins a User as a Member with a valid token", () => {
    const db = seed()
    const token = getOrCreateInviteToken(db, 1)
    expect(joinByInvite(db, "joiner", token, NOW + 5)).toEqual({ status: "joined", slug: "alpha" })
    expect(db.select().from(squadMembers).where(eq(squadMembers.userId, "joiner")).get()).toMatchObject({ squadId: 1, role: "member", joinedAt: NOW + 5 })
  })
  it("answers already-member without touching the row (an Owner stays Owner)", () => {
    const db = seed()
    const token = getOrCreateInviteToken(db, 1)
    expect(joinByInvite(db, "owner", token)).toEqual({ status: "already-member", slug: "alpha" })
    expect(joinByInvite(db, "member", token)).toEqual({ status: "already-member", slug: "alpha" })
    expect(roles(db)).toEqual(["member:member", "owner:owner"])
  })
  it("rejects a revoked and an unknown token", () => {
    const db = seed()
    const old = getOrCreateInviteToken(db, 1)
    regenerateInviteToken(db, 1)
    expect(joinByInvite(db, "joiner", old)).toEqual({ status: "invalid" })
    expect(joinByInvite(db, "joiner", "nope")).toEqual({ status: "invalid" })
    expect(roles(db)).toEqual(["member:member", "owner:owner"])
  })
  it("lets a removed Member rejoin only with the current link", () => {
    const db = seed()
    const old = getOrCreateInviteToken(db, 1)
    const otherSquadToken = getOrCreateInviteToken(db, 2)
    expect(removeMember(db, 1, "member")).toBe(true) // replaces the link by itself
    const current = getOrCreateInviteToken(db, 1)
    expect(getOrCreateInviteToken(db, 2)).toBe(otherSquadToken)
    expect(joinByInvite(db, "member", old)).toEqual({ status: "invalid" })
    expect(roles(db)).toEqual(["owner:owner"])
    expect(joinByInvite(db, "member", current).status).toBe("joined")
  })
})

describe("Members", () => {
  it("lists the Owner first, with join dates", () => {
    const db = seed()
    joinByInvite(db, "joiner", getOrCreateInviteToken(db, 1), NOW + 9)
    expect(listMembers(db, 1).map((member) => [member.userId, member.role, member.joinedAt])).toEqual([["owner", "owner", NOW], ["member", "member", NOW + 1], ["joiner", "member", NOW + 9]])
  })
  it("never removes the Owner, and keeps the link when nobody was removed", () => {
    const db = seed()
    const token = getOrCreateInviteToken(db, 1)
    expect(removeMember(db, 1, "owner")).toBe(false)
    expect(removeMember(db, 1, "joiner")).toBe(false)
    expect(getOrCreateInviteToken(db, 1)).toBe(token)
  })
})

describe("transferOwnership", () => {
  it("leaves exactly one Owner and updates the Squad", () => {
    const db = seed()
    expect(transferOwnership(db, 1, "owner", "member")).toBe(true)
    expect(roles(db)).toEqual(["member:owner", "owner:member"])
    expect(db.select().from(squads).where(eq(squads.id, 1)).get()?.ownerUserId).toBe("member")
  })
  it("changes nothing for a non-member target, a self transfer or a caller who is not the Owner", () => {
    const db = seed()
    expect(transferOwnership(db, 1, "owner", "joiner")).toBe(false)
    expect(transferOwnership(db, 1, "owner", "owner")).toBe(false)
    expect(transferOwnership(db, 1, "member", "owner")).toBe(false)
    expect(roles(db)).toEqual(["member:member", "owner:owner"])
    expect(db.select().from(squads).where(eq(squads.id, 1)).get()?.ownerUserId).toBe("owner")
  })
})

describe("getSquadNameByInviteToken", () => {
  it("returns only the Squad name for a current token, and null once revoked or unknown", () => {
    const db = seed()
    const token = getOrCreateInviteToken(db, 1)
    expect(getSquadNameByInviteToken(db, token)).toBe("Alpha")
    regenerateInviteToken(db, 1)
    expect(getSquadNameByInviteToken(db, token)).toBeNull()
    expect(getSquadNameByInviteToken(db, "nope")).toBeNull()
  })
})
