import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { squadMembers, squads, users } from "@/db/schema"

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

import { regenerateInviteLink, removeSquadMember, transferSquadOwnership } from "./members"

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
