import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { playerInvites, players, squadMembers, squadPlayers, squads, users } from "@/db/schema"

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

import { createPlayerInviteLink, regenerateInviteLink, removeSquadMember, revokePlayerInviteLink, setMemberLinkedPlayer, transferSquadOwnership } from "./members"

const NOW = Date.parse("2026-11-20T12:00:00Z")
let db: ReturnType<typeof openDatabase>["db"]

beforeEach(() => {
  db = openDatabase(":memory:").db
  migrateDatabase(db)
  harness.database = db
  harness.userId = null
  for (const id of ["owner", "member", "other", "outsider"]) db.insert(users).values({ id, name: id, email: `${id}@example.test`, createdAt: new Date(NOW), updatedAt: new Date(NOW) }).run()
  db.insert(squads).values({ id: 1, name: "Squad", slug: "squad", ownerUserId: "owner", inviteToken: "current-token", createdAt: NOW }).run()
  db.insert(squadMembers).values([
    { squadId: 1, userId: "owner", role: "owner", joinedAt: NOW }, { squadId: 1, userId: "member", role: "member", joinedAt: NOW }, { squadId: 1, userId: "other", role: "member", joinedAt: NOW },
  ]).run()
})

const actions = {
  regenerateInviteLink: () => regenerateInviteLink("squad"),
  removeSquadMember: () => removeSquadMember("squad", "other"),
  transferSquadOwnership: () => transferSquadOwnership("squad", "other"),
  setMemberLinkedPlayer: () => setMemberLinkedPlayer("squad", "other", "p1"),
}
const token = () => db.select().from(squads).get()!.inviteToken
const memberCount = () => db.select().from(squadMembers).where(eq(squadMembers.squadId, 1)).all().length

describe("Owner-only member actions", () => {
  it.each(Object.keys(actions) as (keyof typeof actions)[])("%s: rejects signed out, a non-member and a Member, changing nothing", async (name) => {
    for (const userId of [null, "outsider", "member"]) {
      harness.userId = userId
      await expect(actions[name]()).rejects.toThrow()
    }
    expect(token()).toBe("current-token")
    expect(memberCount()).toBe(3)
    expect(db.select().from(squads).get()?.ownerUserId).toBe("owner")
  })

  it("lets the Owner create and revoke a personal link", async () => {
    harness.userId = "owner"
    db.insert(players).values({ puuid: "p1", riotId: "p1#EU", region: "eu" }).run()
    db.insert(squadPlayers).values({ squadId: 1, puuid: "p1", addedAt: NOW }).run()
    expect(await createPlayerInviteLink("squad", "p1")).toEqual({ ok: true })
    expect(db.select().from(playerInvites).all()).toHaveLength(1)
    expect(await revokePlayerInviteLink("squad", "p1")).toEqual({ ok: true })
    expect(await revokePlayerInviteLink("squad", "p1")).toEqual({ ok: false, error: expect.any(String) })
    expect(await createPlayerInviteLink("squad", { puuid: "p1" } as unknown as string)).toEqual({ ok: false, error: expect.any(String) })
  })

  it("lets the Owner regenerate the link", async () => {
    harness.userId = "owner"
    await regenerateInviteLink("squad")
    expect(token()).not.toBe("current-token")
  })

  it("lets the Owner remove a Member but not themselves", async () => {
    harness.userId = "owner"
    expect(await removeSquadMember("squad", "other")).toEqual({ ok: true })
    expect(await removeSquadMember("squad", "owner")).toEqual({ ok: false })
    expect(memberCount()).toBe(2)
  })

  it("lets the Owner transfer ownership, after which the old Owner is rejected", async () => {
    harness.userId = "owner"
    expect(await transferSquadOwnership("squad", "other")).toEqual({ ok: true })
    await expect(regenerateInviteLink("squad")).rejects.toThrow()
    harness.userId = "other"
    await expect(regenerateInviteLink("squad")).resolves.toEqual({ ok: true })
  })
})

describe("setMemberLinkedPlayer", () => {
  const linkOf = (userId: string) => db.select().from(squadMembers).all().find((row) => row.userId === userId)!.linkedPuuid

  beforeEach(() => {
    harness.userId = "owner"
    for (const puuid of ["p1", "p2"]) db.insert(players).values({ puuid, riotId: `${puuid}#EU`, region: "eu" }).run()
    db.insert(squadPlayers).values([{ squadId: 1, puuid: "p1", addedAt: NOW }, { squadId: 1, puuid: "p2", status: "removed", removedAt: NOW, addedAt: NOW }]).run()
  })

  it("lets the Owner set and clear anyone's link, their own included", async () => {
    for (const userId of ["member", "owner"]) {
      expect(await setMemberLinkedPlayer("squad", userId, "p1")).toEqual({ ok: true })
      expect(linkOf(userId)).toBe("p1")
      expect(await setMemberLinkedPlayer("squad", userId, null)).toEqual({ ok: true })
      expect(linkOf(userId)).toBeNull()
    }
  })

  it("rejects a taken player, a removed or unknown player and a person outside the Squad", async () => {
    await setMemberLinkedPlayer("squad", "member", "p1")
    for (const [userId, puuid] of [["other", "p1"], ["other", "p2"], ["other", "nobody"], ["outsider", null]] as const) {
      expect(await setMemberLinkedPlayer("squad", userId, puuid)).toEqual({ ok: false, error: expect.any(String) })
    }
    expect([linkOf("member"), linkOf("other")]).toEqual(["p1", null])
  })

  it("rejects a user or player of another Squad, and ids that are not strings", async () => {
    db.insert(squads).values({ id: 2, name: "Two", slug: "two", ownerUserId: "outsider", inviteToken: "two-token", createdAt: NOW }).run()
    db.insert(players).values({ puuid: "p3", riotId: "p3#EU", region: "eu" }).run()
    db.insert(squadPlayers).values({ squadId: 2, puuid: "p3", addedAt: NOW }).run()
    db.insert(squadMembers).values({ squadId: 2, userId: "outsider", role: "owner", joinedAt: NOW }).run()
    const noSuchPerson = { ok: false, error: "That person is no longer in this Squad" }
    const noSuchPlayer = { ok: false, error: "Pick a player tracked by this Squad" }
    expect(await setMemberLinkedPlayer("squad", "outsider", "p1")).toEqual(noSuchPerson)
    expect(await setMemberLinkedPlayer("squad", "member", "p3")).toEqual(noSuchPlayer)
    expect(await setMemberLinkedPlayer("squad", { id: "member" } as unknown as string, "p1")).toEqual(noSuchPerson)
    expect(await setMemberLinkedPlayer("squad", "member", { puuid: "p1" } as unknown as string)).toEqual(noSuchPlayer)
    expect([linkOf("member"), linkOf("outsider")]).toEqual([null, null])
  })

  it("keeps links with their people through an ownership transfer, and drops a removed Member's", async () => {
    await setMemberLinkedPlayer("squad", "other", "p1")
    await transferSquadOwnership("squad", "other")
    expect(linkOf("other")).toBe("p1")
    harness.userId = "other"
    await transferSquadOwnership("squad", "member")
    harness.userId = "member"
    await removeSquadMember("squad", "other")
    expect(await setMemberLinkedPlayer("squad", "owner", "p1")).toEqual({ ok: true })
  })
})
