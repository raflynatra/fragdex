import { and, eq } from "drizzle-orm"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { accounts, players, sessions, squadMembers, squadPlayers, squads, users } from "@/db/schema"

const harness = vi.hoisted(() => ({ userId: null as string | null, database: null as unknown }))
vi.mock("@/lib/session", () => ({
  requireUser: async () => ({ id: harness.userId }),
  requireUserForAction: async () => {
    if (!harness.userId) throw new Error("Not signed in")
    return { id: harness.userId }
  },
}))
vi.mock("@/db/connection", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/db/connection")>()
  return { ...original, openDatabase: (path?: string) => (path ? original.openDatabase(path) : { db: harness.database, sqlite: { close() {} } }) }
})
vi.mock("next/cache", () => ({ revalidatePath: () => {} }))

import { getLinkedPlayer } from "@/db/squads"
import { listAccountSquads, listSignInProviders } from "@/db/account"
import { deleteAccount, leaveSquad, setLinkedPlayer } from "./account"

const NOW = Date.parse("2026-11-20T12:00:00Z")
let db: ReturnType<typeof openDatabase>["db"]

beforeEach(() => {
  db = openDatabase(":memory:").db
  migrateDatabase(db)
  harness.database = db
  harness.userId = null
  for (const id of ["owner", "member", "other", "outsider"]) db.insert(users).values({ id, name: id, email: `${id}@example.test`, createdAt: new Date(NOW), updatedAt: new Date(NOW) }).run()
  db.insert(squads).values([
    { id: 1, name: "Alpha", slug: "alpha", ownerUserId: "owner", createdAt: NOW },
    { id: 2, name: "Beta", slug: "beta", ownerUserId: "owner", createdAt: NOW },
  ]).run()
  db.insert(squadMembers).values([
    { squadId: 1, userId: "owner", role: "owner", joinedAt: NOW }, { squadId: 1, userId: "member", role: "member", joinedAt: NOW }, { squadId: 1, userId: "other", role: "member", linkedPuuid: "p1", joinedAt: NOW },
    { squadId: 2, userId: "owner", role: "owner", joinedAt: NOW }, { squadId: 2, userId: "member", role: "member", joinedAt: NOW + 1 },
  ]).run()
  for (const puuid of ["p1", "p2", "p3"]) db.insert(players).values({ puuid, riotId: `${puuid}#EU`, region: "eu" }).run()
  db.insert(squadPlayers).values([
    { squadId: 1, puuid: "p1", addedAt: NOW }, { squadId: 1, puuid: "p2", addedAt: NOW }, { squadId: 1, puuid: "p3", status: "removed", removedAt: NOW, addedAt: NOW },
    { squadId: 2, puuid: "p3", addedAt: NOW },
  ]).run()
})

const linked = (squadId: number, userId: string) => getLinkedPlayer(db, squadId, userId)

describe("setLinkedPlayer", () => {
  it("rejects signed out and a non-member", async () => {
    await expect(setLinkedPlayer("alpha", "p1")).rejects.toThrow()
    harness.userId = "outsider"
    await expect(setLinkedPlayer("alpha", "p1")).rejects.toThrow()
  })

  it("sets, changes and clears only the caller's own row", async () => {
    harness.userId = "member"
    expect(await setLinkedPlayer("alpha", "p2")).toEqual({ ok: true })
    expect(linked(1, "member")).toBe("p2")
    expect(linked(1, "other")).toBe("p1")
    expect(linked(2, "member")).toBeNull()
    expect(await setLinkedPlayer("alpha", null)).toEqual({ ok: true })
    expect(linked(1, "member")).toBeNull()
    expect(linked(1, "other")).toBe("p1")
  })

  it("rejects a player outside the Squad, a removed player and an unknown puuid", async () => {
    harness.userId = "member"
    for (const puuid of ["p3", "nobody"]) expect(await setLinkedPlayer("alpha", puuid)).toEqual({ ok: false, error: expect.any(String) })
    expect(linked(1, "member")).toBeNull()
  })

  it("changes only that Squad's featured player", async () => {
    harness.userId = "member"
    await setLinkedPlayer("alpha", "p1")
    expect(linked(1, "member")).toBe("p1")
    expect(linked(2, "member")).toBeNull()
    expect(listAccountSquads(db, "member").map((squad) => [squad.slug, squad.linkedPuuid])).toEqual([["alpha", "p1"], ["beta", null]])
  })
})

describe("leaveSquad", () => {
  it("lets a Member leave, dropping their Linked Player, and touches nobody else", async () => {
    harness.userId = "other"
    expect(await leaveSquad("alpha")).toEqual({ ok: true })
    expect(db.select().from(squadMembers).where(eq(squadMembers.squadId, 1)).all().map((row) => row.userId).sort()).toEqual(["member", "owner"])
    expect(listAccountSquads(db, "other")).toEqual([])
  })

  it("blocks the Owner with a message and rejects signed out and non-members", async () => {
    harness.userId = "owner"
    expect(await leaveSquad("alpha")).toEqual({ ok: false, error: expect.stringContaining("Transfer ownership") })
    expect(db.select().from(squadMembers).where(and(eq(squadMembers.squadId, 1), eq(squadMembers.userId, "owner"))).get()).toBeDefined()
    harness.userId = "outsider"
    await expect(leaveSquad("alpha")).rejects.toThrow()
    harness.userId = null
    await expect(leaveSquad("alpha")).rejects.toThrow()
  })
})

describe("deleteAccount", () => {
  const sessionFor = (userId: string, token: string) => db.insert(sessions).values({ id: token, userId, token, expiresAt: new Date(NOW + 1e9), createdAt: new Date(NOW), updatedAt: new Date(NOW) }).run()

  it("throws when signed out", async () => {
    await expect(deleteAccount()).rejects.toThrow()
  })

  it("is blocked while the User owns a Squad", async () => {
    sessionFor("owner", "s1")
    harness.userId = "owner"
    expect(await deleteAccount()).toEqual({ ok: false, error: expect.stringContaining("Transfer ownership") })
    expect(db.select().from(users).where(eq(users.id, "owner")).get()).toBeDefined()
    expect(db.select().from(sessions).all()).toHaveLength(1)
  })

  it("is blocked while an owned Squad is still queued for deletion", async () => {
    db.delete(squadMembers).where(eq(squadMembers.squadId, 2)).run() // what queueDeleteSquad does at once
    db.delete(squadMembers).where(and(eq(squadMembers.squadId, 1), eq(squadMembers.userId, "owner"))).run()
    harness.userId = "owner"
    expect(await deleteAccount()).toEqual({ ok: false, error: expect.stringContaining("being deleted") })
  })

  it("deletes a Member's user, every session, OAuth accounts and memberships, leaving other Users alone", async () => {
    sessionFor("member", "s1")
    sessionFor("member", "s2")
    sessionFor("other", "s3")
    db.insert(accounts).values({ id: "a1", userId: "member", providerId: "discord", accountId: "d1", createdAt: new Date(NOW), updatedAt: new Date(NOW) }).run()
    harness.userId = "member"
    expect(await deleteAccount()).toEqual({ ok: true })
    expect(db.select().from(users).where(eq(users.id, "member")).get()).toBeUndefined()
    expect(db.select().from(sessions).all().map((row) => row.userId)).toEqual(["other"])
    expect(db.select().from(accounts).all()).toEqual([])
    expect(db.select().from(squadMembers).where(eq(squadMembers.userId, "member")).all()).toEqual([])
    expect(db.select().from(squadMembers).where(eq(squadMembers.userId, "other")).all()).toHaveLength(1)
  })
})

describe("listAccountSquads", () => {
  it("lists the caller's Squads with role and active Tracked Players, and hides a Squad being deleted", () => {
    expect(listAccountSquads(db, "member")).toEqual([
      { squadId: 1, slug: "alpha", name: "Alpha", role: "member", linkedPuuid: null, joinedAt: NOW, memberCount: 3, trackedPlayers: [{ puuid: "p1", riotId: "p1#EU" }, { puuid: "p2", riotId: "p2#EU" }] },
      { squadId: 2, slug: "beta", name: "Beta", role: "member", linkedPuuid: null, joinedAt: NOW + 1, memberCount: 2, trackedPlayers: [{ puuid: "p3", riotId: "p3#EU" }] },
    ])
    db.delete(squadMembers).where(eq(squadMembers.squadId, 2)).run()
    expect(listAccountSquads(db, "member").map((squad) => squad.slug)).toEqual(["alpha"])
  })
})

describe("listSignInProviders", () => {
  it("lists each provider of the User once", () => {
    for (const [id, providerId] of [["a1", "google"], ["a2", "discord"]]) db.insert(accounts).values({ id, userId: "member", providerId, accountId: id, createdAt: new Date(NOW), updatedAt: new Date(NOW) }).run()
    expect(listSignInProviders(db, "member")).toEqual(["discord", "google"])
    expect(listSignInProviders(db, "other")).toEqual([])
  })
})
