import { beforeEach, describe, expect, it, vi } from "vitest"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { squadApiKeys, squadMembers, squads, syncJobs, users } from "@/db/schema"
import { decryptApiKey } from "@/lib/api-key-crypto"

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

import { removeApiKey, saveApiKey } from "./api-keys"

const NOW = Date.parse("2026-11-20T12:00:00Z")
const PLAIN_KEY = "HDEV-0123456789-abcd"
let db: ReturnType<typeof openDatabase>["db"]

beforeEach(() => {
  process.env.KEY_ENCRYPTION_SECRET = "test-secret"
  db = openDatabase(":memory:").db
  migrateDatabase(db)
  harness.database = db
  harness.userId = null
  for (const id of ["owner", "member", "outsider"]) db.insert(users).values({ id, name: id, email: `${id}@example.test`, createdAt: new Date(NOW), updatedAt: new Date(NOW) }).run()
  db.insert(squads).values({ id: 1, name: "Squad", slug: "squad", ownerUserId: "owner", createdAt: NOW }).run()
  db.insert(squadMembers).values([{ squadId: 1, userId: "owner", role: "owner", joinedAt: NOW }, { squadId: 1, userId: "member", role: "member", joinedAt: NOW }]).run()
})

describe("API Key actions", () => {
  it.each([["saveApiKey", () => saveApiKey("squad", PLAIN_KEY)], ["removeApiKey", () => removeApiKey("squad")]])("%s: rejects signed out, a non-member and a Member, changing nothing", async (_name, run) => {
    db.insert(squadApiKeys).values({ squadId: 1, ciphertext: "c", iv: "i", authTag: "t", last4: "0000", status: "valid" }).run()
    for (const userId of [null, "outsider", "member"]) {
      harness.userId = userId
      await expect(run()).rejects.toThrow()
    }
    expect(db.select().from(squadApiKeys).all()).toHaveLength(1)
    expect(db.select().from(squadApiKeys).get()?.last4).toBe("0000")
    expect(db.select().from(syncJobs).all()).toHaveLength(0)
  })

  it("the Owner saves a key encrypted as checking, queues verify_key, and the result carries no key", async () => {
    harness.userId = "owner"
    const result = await saveApiKey("squad", `  ${PLAIN_KEY} `)
    expect(result).toEqual({ ok: true })
    const stored = db.select().from(squadApiKeys).get()!
    expect(stored).toMatchObject({ squadId: 1, last4: "abcd", status: "checking" })
    expect(JSON.stringify(stored)).not.toContain(PLAIN_KEY)
    expect(decryptApiKey(stored, "test-secret")).toBe(PLAIN_KEY)
    expect(db.select().from(syncJobs).all()).toMatchObject([{ kind: "verify_key", squadId: 1, status: "pending" }])
  })

  it("saving again replaces the key and goes back to checking", async () => {
    harness.userId = "owner"
    await saveApiKey("squad", PLAIN_KEY)
    db.update(squadApiKeys).set({ status: "valid" }).run()
    await saveApiKey("squad", "HDEV-new-key-wxyz")
    expect(db.select().from(squadApiKeys).all()).toMatchObject([{ last4: "wxyz", status: "checking" }])
  })

  it("rejects an empty or malformed key without storing it", async () => {
    harness.userId = "owner"
    expect(await saveApiKey("squad", "   ")).toMatchObject({ ok: false })
    expect(await saveApiKey("squad", "two words")).toMatchObject({ ok: false })
    expect(db.select().from(squadApiKeys).all()).toHaveLength(0)
  })

  it("the Owner removes the key", async () => {
    harness.userId = "owner"
    await saveApiKey("squad", PLAIN_KEY)
    expect(await removeApiKey("squad")).toEqual({ ok: true })
    expect(db.select().from(squadApiKeys).all()).toHaveLength(0)
  })
})
