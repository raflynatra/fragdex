import { eq } from "drizzle-orm"
import { describe, expect, it, vi } from "vitest"
import { migrateDatabase, openDatabase } from "./connection"
import { players, squadMembers, squadPlayers, squads, users } from "./schema"
import { canCreateSquads, claimUnownedSquad, claimUnownedSquadIfOperator, createSquad, isOperator, listUsersWithSquads, setCanCreateSquads, slugifySquadName, uniqueSquadSlug, getLinkedPlayer, getSquadAccess, getSquadTrackedPuuids, listUserSquads } from "./squads"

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

describe("Operator and Creator checks", () => {
  it("matches the Operator email case-insensitively", () => {
    expect(isOperator({ email: "Op@Example.test" }, "op@example.TEST")).toBe(true)
    expect(isOperator({ email: "other@example.test" }, "op@example.test")).toBe(false)
  })
  it("makes the Operator and granted Users Creators, nobody else", () => {
    expect(canCreateSquads({ email: "op@example.test", canCreateSquads: false }, "OP@example.test")).toBe(true)
    expect(canCreateSquads({ email: "friend@example.test", canCreateSquads: true }, "op@example.test")).toBe(true)
    expect(canCreateSquads({ email: "friend@example.test", canCreateSquads: false }, "op@example.test")).toBe(false)
  })
  it("grants and revokes, and says when the User is unknown", () => {
    const db = seed()
    expect(setCanCreateSquads(db, "member", true)).toBe(true)
    expect(listUsersWithSquads(db).find((user) => user.id === "member")?.canCreateSquads).toBe(true)
    expect(setCanCreateSquads(db, "member", false)).toBe(true)
    expect(setCanCreateSquads(db, "ghost", true)).toBe(false)
  })
  it("lists every User with their Squads and roles", () => {
    const listed = listUsersWithSquads(seed())
    expect(listed.map((user) => user.id).sort()).toEqual(["member", "operator", "outsider", "owner"])
    expect(listed.find((user) => user.id === "member")?.squads).toEqual([{ name: "Beta", slug: "beta", role: "member" }, { name: "Alpha", slug: "alpha", role: "member" }])
    expect(listed.find((user) => user.id === "outsider")?.squads).toEqual([])
  })
})

describe("Squad slugs", () => {
  it("slugifies to lowercase ASCII with hyphens, trimmed, never empty", () => {
    expect(slugifySquadName("  Friday Five!! ")).toBe("friday-five")
    expect(slugifySquadName("Café  Ünïcode")).toBe("cafe-unicode")
    expect(slugifySquadName("日本語 ***")).toBe("squad")
    expect(slugifySquadName("a".repeat(80))).toHaveLength(40)
    expect(slugifySquadName("word ".repeat(20)).endsWith("-")).toBe(false)
  })
  it("adds a numeric suffix on collisions", () => {
    const db = seed()
    expect(uniqueSquadSlug(db, "Gamma")).toBe("gamma")
    expect(uniqueSquadSlug(db, "Alpha")).toBe("alpha-2")
    createSquad(db, "owner", "Alpha", NOW)
    expect(uniqueSquadSlug(db, "alpha")).toBe("alpha-3")
  })
  it("avoids reserved words and the migrated Squad slug", () => {
    const db = seed()
    expect(uniqueSquadSlug(db, "Admin")).toBe("admin-2")
    expect(uniqueSquadSlug(db, "Settings")).toBe("settings-2")
    expect(uniqueSquadSlug(db, "Squad")).toBe("squad-2")
  })
})

describe("createSquad", () => {
  it("makes the creator the Owner in both places and returns the slug", () => {
    const db = seed()
    expect(createSquad(db, "outsider", "Night Owls", NOW)).toBe("night-owls")
    const created = db.select().from(squads).where(eq(squads.slug, "night-owls")).get()!
    expect(created).toMatchObject({ name: "Night Owls", ownerUserId: "outsider", createdAt: NOW })
    expect(getSquadAccess(db, "outsider", "night-owls")).toMatchObject({ squadId: created.id, role: "owner" })
  })
  it("gives two Squads with the same name different slugs", () => {
    const db = seed()
    expect([createSquad(db, "owner", "Same"), createSquad(db, "member", "Same")]).toEqual(["same", "same-2"])
  })
})
