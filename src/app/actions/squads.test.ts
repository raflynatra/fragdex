import { beforeEach, describe, expect, it, vi } from "vitest"
import { E2E_AUTH_ENV } from "../../../e2e/auth-env"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { squadMembers, squads, users } from "@/db/schema"

// The seam: a mocked session (who is signed in) and one in-memory database shared by the actions.
const harness = vi.hoisted(() => ({ userId: null as string | null, database: null as unknown }))
vi.mock("@/lib/session", () => ({
  requireUserForAction: async () => {
    if (!harness.userId) throw new Error("Not signed in")
    return { id: harness.userId }
  },
}))
vi.mock("@/db/connection", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/db/connection")>()
  return { ...original, openDatabase: (path?: string) => (path ? original.openDatabase(path) : { db: harness.database, sqlite: { close() {} } }) }
})

import { createSquad, setCanCreateSquads } from "./squads"

const NOW = Date.parse("2026-11-20T12:00:00Z")
let db: ReturnType<typeof openDatabase>["db"]

beforeEach(() => {
  for (const [name, value] of Object.entries(E2E_AUTH_ENV)) vi.stubEnv(name, value)
  db = openDatabase(":memory:").db
  migrateDatabase(db)
  harness.database = db
  harness.userId = null
  const emails = { operator: E2E_AUTH_ENV.OPERATOR_EMAIL, creator: "creator@example.test", plain: "plain@example.test" }
  for (const [id, email] of Object.entries(emails)) {
    db.insert(users).values({ id, name: id, email, canCreateSquads: id === "creator", createdAt: new Date(NOW), updatedAt: new Date(NOW) }).run()
  }
})

const canCreate = (userId: string) => db.select().from(users).all().find((user) => user.id === userId)!.canCreateSquads

describe("setCanCreateSquads", () => {
  it.each([null, "plain", "creator"])("rejects %s: only the Operator toggles Creators", async (userId) => {
    harness.userId = userId
    await expect(setCanCreateSquads("plain", true)).rejects.toThrow()
    expect(canCreate("plain")).toBe(false)
  })
  it("lets the Operator grant and revoke", async () => {
    harness.userId = "operator"
    await setCanCreateSquads("plain", true)
    expect(canCreate("plain")).toBe(true)
    await setCanCreateSquads("plain", false)
    expect(canCreate("plain")).toBe(false)
  })
})

describe("createSquad", () => {
  it.each([null, "plain"])("rejects %s: a non-Creator can't create a Squad", async (userId) => {
    harness.userId = userId
    await expect(createSquad("Nope")).rejects.toThrow()
    expect(db.select().from(squads).all()).toEqual([])
  })
  it.each(["creator", "operator"])("lets %s create a Squad and become its Owner", async (userId) => {
    harness.userId = userId
    expect(await createSquad("  Night Owls ")).toEqual({ ok: true, slug: "night-owls" })
    expect(db.select().from(squads).get()).toMatchObject({ name: "Night Owls", ownerUserId: userId })
    expect(db.select().from(squadMembers).all()).toMatchObject([{ userId, role: "owner" }])
  })
  it("rejects a blank or over-long name without creating anything", async () => {
    harness.userId = "creator"
    expect((await createSquad("   ")).ok).toBe(false)
    expect((await createSquad("x".repeat(51))).ok).toBe(false)
    expect(db.select().from(squads).all()).toEqual([])
  })
  it("stops a revoked Creator at once", async () => {
    harness.userId = "operator"
    await setCanCreateSquads("creator", false)
    harness.userId = "creator"
    await expect(createSquad("Late")).rejects.toThrow()
  })
})
