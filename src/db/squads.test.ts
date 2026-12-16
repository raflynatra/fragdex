import { eq } from "drizzle-orm"
import { describe, expect, it, vi } from "vitest"
import { migrateDatabase, openDatabase } from "./connection"
import { players, squadMembers, squadPlayers, squads, users } from "./schema"
import { claimUnownedSquad, claimUnownedSquadIfOperator, getLinkedPlayer, getSquadAccess, getSquadTrackedPuuids, listUserSquads } from "./squads"

const NOW = Date.parse("2026-11-20T12:00:00Z")

function seed() {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  for (const id of ["owner", "member", "outsider", "operator"]) {
    db.insert(users).values({ id, name: id, email: `${id}@example.test`, createdAt: new Date(NOW), updatedAt: new Date(NOW) }).run()
  }
  db.insert(squads).values([{ id: 1, name: "Alpha", slug: "alpha", ownerUserId: "owner", createdAt: NOW }, { id: 2, name: "Beta", slug: "beta", ownerUserId: "owner", createdAt: NOW }]).run()
  db.insert(squadMembers).values([
    { squadId: 1, userId: "owner", role: "owner", joinedAt: NOW },
    { squadId: 1, userId: "member", role: "member", linkedPuuid: "p1", joinedAt: NOW + 1 },
    { squadId: 2, userId: "member", role: "member", joinedAt: NOW },
  ]).run()
  return db
}

describe("getSquadAccess", () => {
  const db = seed()
  it("gives the Owner and a Member their role", () => {
    expect(getSquadAccess(db, "owner", "alpha")).toEqual({ squadId: 1, slug: "alpha", name: "Alpha", role: "owner" })
    expect(getSquadAccess(db, "member", "alpha")?.role).toBe("member")
  })
  it("gives a non-member and an unknown slug nothing", () => {
    expect(getSquadAccess(db, "outsider", "alpha")).toBeNull()
    expect(getSquadAccess(db, "member", "nope")).toBeNull()
    expect(getSquadAccess(db, "owner", "beta")).toBeNull() // owning one Squad grants nothing in another
  })
  it("lists only the Squads the User belongs to", () => {
    expect(listUserSquads(db, "member").map((access) => [access.slug, access.role])).toEqual([["beta", "member"], ["alpha", "member"]])
    expect(listUserSquads(db, "outsider")).toEqual([])
  })
})

describe("Squad players and the Linked Player", () => {
  it("counts only active Squad players and reads the Member's link", () => {
    const db = seed()
    db.insert(squadPlayers).values([
      { squadId: 1, puuid: "p1", addedAt: NOW }, { squadId: 1, puuid: "p2", status: "removed", removedAt: NOW, addedAt: NOW }, { squadId: 2, puuid: "p3", addedAt: NOW },
    ]).run()
    expect(getSquadTrackedPuuids(db, 1)).toEqual(["p1"])
    expect(getLinkedPlayer(db, 1, "member")).toBe("p1")
    expect(getLinkedPlayer(db, 1, "owner")).toBeNull()
    expect(getLinkedPlayer(db, 1, "outsider")).toBeNull()
  })
})

describe("Operator claim", () => {
  function seedUnowned() {
    const { db } = openDatabase(":memory:")
    migrateDatabase(db)
    db.insert(users).values({ id: "operator", name: "Op", email: "op@example.test", createdAt: new Date(NOW), updatedAt: new Date(NOW) }).run()
    db.insert(players).values([{ puuid: "p1", riotId: "A#1", region: "eu" }, { puuid: "admin", riotId: "B#1", region: "eu", isAdmin: true }]).run()
    db.insert(squads).values({ id: 1, name: "Squad", slug: "squad", createdAt: NOW }).run()
    db.insert(squadPlayers).values([{ squadId: 1, puuid: "p1", addedAt: NOW }, { squadId: 1, puuid: "admin", addedAt: NOW }]).run()
    return db
  }

  it("makes the User Owner and links the old Admin player, once", () => {
    const db = seedUnowned()
    expect(claimUnownedSquad(db, "operator", NOW)).toBe(true)
    expect(db.select().from(squads).get()?.ownerUserId).toBe("operator")
    expect(getSquadAccess(db, "operator", "squad")?.role).toBe("owner")
    expect(getLinkedPlayer(db, 1, "operator")).toBe("admin")
    expect(claimUnownedSquad(db, "operator", NOW)).toBe(false)
    expect(db.select().from(squadMembers).all()).toHaveLength(1)
  })

  it("does nothing when no Squad is unowned, and does not take an owned one", () => {
    const db = seedUnowned()
    db.insert(users).values({ id: "first", name: "F", email: "f@example.test", createdAt: new Date(NOW), updatedAt: new Date(NOW) }).run()
    db.update(squads).set({ ownerUserId: "first" }).where(eq(squads.id, 1)).run()
    expect(claimUnownedSquad(db, "operator", NOW)).toBe(false)
    expect(db.select().from(squadMembers).all()).toEqual([])
  })

  it("links nobody when there is no legacy Admin", () => {
    const db = seedUnowned()
    db.update(players).set({ isAdmin: false }).run()
    claimUnownedSquad(db, "operator", NOW)
    expect(getLinkedPlayer(db, 1, "operator")).toBeNull()
  })

  it("claims for the Operator email in a different case, never for anyone else", () => {
    const db = seedUnowned()
    expect(claimUnownedSquadIfOperator(db, { id: "outsider", email: "other@example.test" }, "OP@example.test")).toBe(false)
    expect(db.select().from(squads).get()?.ownerUserId).toBeNull()
    expect(claimUnownedSquadIfOperator(db, { id: "operator", email: "op@Example.test" }, "OP@example.test")).toBe(true)
    expect(db.select().from(squads).get()?.ownerUserId).toBe("operator")
  })

  it("starts no write transaction once nothing is unowned", () => {
    const db = seedUnowned()
    const transaction = vi.spyOn(db, "transaction")
    expect(claimUnownedSquad(db, "operator", NOW)).toBe(true)
    expect(transaction).toHaveBeenCalledTimes(1)
    expect(claimUnownedSquad(db, "operator", NOW)).toBe(false)
    expect(transaction).toHaveBeenCalledTimes(1)
  })
})
