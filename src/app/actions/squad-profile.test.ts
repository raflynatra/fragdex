import { beforeEach, describe, expect, it, vi } from "vitest"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { squadApiKeys, squadMembers, squads, syncJobs, users } from "@/db/schema"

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

import { changeSquadSlug, deleteSquad, renameSquad } from "./squad-profile"

const NOW = Date.parse("2026-11-20T12:00:00Z")
let db: ReturnType<typeof openDatabase>["db"]

beforeEach(() => {
  db = openDatabase(":memory:").db
  migrateDatabase(db)
  harness.database = db
  harness.userId = null
  for (const id of ["owner", "member", "outsider"]) db.insert(users).values({ id, name: id, email: `${id}@example.test`, createdAt: new Date(NOW), updatedAt: new Date(NOW) }).run()
  db.insert(squads).values([
    { id: 1, name: "Night Owls", slug: "night-owls", ownerUserId: "owner", inviteToken: "token", createdAt: NOW },
    { id: 2, name: "Other", slug: "other", ownerUserId: "outsider", createdAt: NOW },
  ]).run()
  db.insert(squadMembers).values([
    { squadId: 1, userId: "owner", role: "owner", joinedAt: NOW }, { squadId: 1, userId: "member", role: "member", joinedAt: NOW }, { squadId: 2, userId: "outsider", role: "owner", joinedAt: NOW },
  ]).run()
  db.insert(squadApiKeys).values({ squadId: 1, ciphertext: "c", iv: "i", authTag: "t", last4: "abcd", status: "valid" }).run()
})

const actions = {
  renameSquad: () => renameSquad("night-owls", "Renamed"),
  changeSquadSlug: () => changeSquadSlug("night-owls", "renamed"),
  deleteSquad: () => deleteSquad("night-owls", "Night Owls"),
}
const squadOne = () => db.select().from(squads).all().find((row) => row.id === 1)!

describe("Owner-only Squad profile actions", () => {
  it.each(Object.keys(actions) as (keyof typeof actions)[])("%s: rejects signed out, a non-member and a Member, changing nothing", async (name) => {
    for (const userId of [null, "outsider", "member"]) {
      harness.userId = userId
      await expect(actions[name]()).rejects.toThrow()
    }
    expect(squadOne()).toMatchObject({ name: "Night Owls", slug: "night-owls", inviteToken: "token" })
    expect(db.select().from(squadMembers).all()).toHaveLength(3)
    expect(db.select().from(syncJobs).all()).toHaveLength(0)
  })

  it("renames, trimming; rejects an empty or too long name", async () => {
    harness.userId = "owner"
    expect(await renameSquad("night-owls", "  Renamed ")).toEqual({ ok: true })
    expect(squadOne().name).toBe("Renamed")
    expect(await renameSquad("night-owls", "  ")).toMatchObject({ ok: false })
    expect(await renameSquad("night-owls", "x".repeat(51))).toMatchObject({ ok: false })
    expect(squadOne().name).toBe("Renamed")
  })

  it("changes the slug and returns it; the old slug stops resolving", async () => {
    harness.userId = "owner"
    expect(await changeSquadSlug("night-owls", "new-name")).toEqual({ ok: true, slug: "new-name" })
    expect(squadOne().slug).toBe("new-name")
    await expect(changeSquadSlug("night-owls", "x")).rejects.toThrow()
  })

  it("rejects a taken, reserved or badly formatted slug with an inline error", async () => {
    harness.userId = "owner"
    expect(await changeSquadSlug("night-owls", "other")).toEqual({ ok: false, error: "That URL is already taken" })
    expect(await changeSquadSlug("night-owls", "settings")).toEqual({ ok: false, error: "That URL is already taken" })
    for (const bad of ["Has Space", "UPPER", "a--b", "-a", "", "x".repeat(41)]) expect(await changeSquadSlug("night-owls", bad)).toMatchObject({ ok: false, error: expect.stringContaining("lowercase") })
    expect(squadOne().slug).toBe("night-owls")
  })

  it("delete needs the exact name", async () => {
    harness.userId = "owner"
    for (const wrong of ["night owls", "Night Owls ", ""]) expect(await deleteSquad("night-owls", wrong)).toEqual({ ok: false, error: "Type the Squad's name exactly to delete it" })
    expect(db.select().from(syncJobs).all()).toHaveLength(0)
    expect(db.select().from(squadMembers).all()).toHaveLength(3)
  })

  it("delete removes members, key and invite at once and queues the worker job; other Squads are untouched", async () => {
    harness.userId = "owner"
    expect(await deleteSquad("night-owls", "Night Owls")).toEqual({ ok: true })
    expect(db.select().from(squadMembers).all().map((row) => row.squadId)).toEqual([2])
    expect(db.select().from(squadApiKeys).all()).toHaveLength(0)
    expect(squadOne().inviteToken).toBeNull()
    expect(db.select().from(syncJobs).all()).toMatchObject([{ kind: "delete_squad", squadId: 1, status: "pending" }])
    harness.userId = "owner"
    await expect(renameSquad("night-owls", "Again")).rejects.toThrow() // no longer a member
  })
})
