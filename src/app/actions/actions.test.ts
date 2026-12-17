import { beforeEach, describe, expect, it, vi } from "vitest"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { players, squadApiKeys, squadMembers, squadPlayers, squads, syncJobs, users } from "@/db/schema"

// The seam: a mocked session (who is signed in) and one in-memory database shared by the actions.
const harness = vi.hoisted(() => ({ userId: null as string | null, database: null as unknown }))
vi.mock("@/lib/session", () => ({
  requireUser: async () => {
    if (!harness.userId) throw new Error("redirected to sign-in")
    return { id: harness.userId }
  },
  requireUserForAction: async () => {
    if (!harness.userId) throw new Error("Not signed in")
    return { id: harness.userId }
  },
}))
vi.mock("@/db/connection", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/db/connection")>()
  // Production code opens with no path (-> the shared test database, never closed); the test itself passes ":memory:".
  return { ...original, openDatabase: (path?: string) => (path ? original.openDatabase(path) : { db: harness.database, sqlite: { close() {} } }) }
})

import { addPlayer, removePlayer, undoRemovePlayer } from "./players"
import { readLatestJobMarker, requestSync } from "./sync"
import { requireSquadAccess } from "@/lib/squad-access"

const NOW = Date.parse("2026-11-20T12:00:00Z")
let db: ReturnType<typeof openDatabase>["db"]

beforeEach(() => {
  db = openDatabase(":memory:").db
  migrateDatabase(db)
  harness.database = db
  harness.userId = null
  for (const id of ["owner", "member", "outsider"]) db.insert(users).values({ id, name: id, email: `${id}@example.test`, createdAt: new Date(NOW), updatedAt: new Date(NOW) }).run()
  db.insert(players).values([
    { puuid: "p1", riotId: "A#1", region: "eu" }, { puuid: "p2", riotId: "B#1", region: "eu" },
    { puuid: "p3", riotId: "C#1", region: "eu", status: "removed", removedAt: Date.now() }, // inside the undo window
  ]).run()
  db.insert(squads).values({ id: 1, name: "Squad", slug: "squad", ownerUserId: "owner", createdAt: NOW }).run()
  db.insert(squadPlayers).values([
    { squadId: 1, puuid: "p1", addedAt: NOW }, { squadId: 1, puuid: "p2", addedAt: NOW },
    { squadId: 1, puuid: "p3", status: "removed", removedAt: Date.now(), addedAt: NOW }, // inside the undo window
  ]).run()
  db.insert(squadMembers).values([{ squadId: 1, userId: "owner", role: "owner", joinedAt: NOW }, { squadId: 1, userId: "member", role: "member", joinedAt: NOW }]).run()
})

const sync = () => requestSync("squad")
const marker = () => readLatestJobMarker("squad")
const editorActions = {
  addPlayer: () => addPlayer("squad", "New#EUW", "eu"),
  removePlayer: () => removePlayer("squad", "p2"),
  undoRemovePlayer: () => undoRemovePlayer("squad", "p3"),
}

describe("Sync now and the live-refresh marker", () => {
  it.each([null, "outsider"])("rejects %s (signed out or a non-member)", async (userId) => {
    harness.userId = userId
    await expect(sync()).rejects.toThrow()
    await expect(marker()).rejects.toThrow()
    expect(db.select().from(syncJobs).all()).toEqual([])
  })

  it.each(["member", "owner"])("lets %s queue a Squad Sync, once", async (userId) => {
    harness.userId = userId
    expect(await sync()).toEqual({ queued: true })
    expect(await sync()).toEqual({ queued: false })
    expect(db.select().from(syncJobs).all()).toMatchObject([{ kind: "sync", squadId: 1, status: "pending" }])
    expect(await marker()).toMatch(/^\d+:\d+:\d+$/)
  })

  it("rejects an unknown Squad slug", async () => {
    harness.userId = "owner"
    await expect(requestSync("nope")).rejects.toThrow()
  })
})

describe("the Settings Players actions", () => {
  it.each(Object.keys(editorActions) as (keyof typeof editorActions)[])("%s: rejects signed out, a non-member and a Member", async (name) => {
    for (const userId of [null, "outsider", "member"]) {
      harness.userId = userId
      await expect(editorActions[name]()).rejects.toThrow()
    }
    expect(db.select().from(syncJobs).all()).toEqual([])
  })

  it("addPlayer answers the API Key error without a valid key, and queues nothing", async () => {
    harness.userId = "owner"
    expect(await addPlayer("squad", "New#EUW", "eu")).toEqual({ ok: false, error: "add an API Key first" })
    db.insert(squadApiKeys).values({ squadId: 1, ciphertext: "c", iv: "i", authTag: "t", last4: "1234", status: "checking" }).run()
    expect(await addPlayer("squad", "New#EUW", "eu")).toEqual({ ok: false, error: "add an API Key first" })
    db.update(squadApiKeys).set({ status: "invalid" }).run()
    expect(await addPlayer("squad", "New#EUW", "eu")).toEqual({ ok: false, error: "add an API Key first" })
    expect(db.select().from(syncJobs).all()).toEqual([])
  })

  it.each(Object.keys(editorActions) as (keyof typeof editorActions)[])("%s: lets the Owner queue a job", async (name) => {
    harness.userId = "owner"
    db.insert(squadApiKeys).values({ squadId: 1, ciphertext: "c", iv: "i", authTag: "t", last4: "1234", status: "valid" }).run()
    expect(await editorActions[name]()).toMatchObject({ ok: true })
    expect(db.select().from(syncJobs).all()).toMatchObject([{ squadId: 1, status: "pending" }])
  })
})

describe("page guard", () => {
  it("answers not-found for a non-member, a Member needing Owner, and an unknown slug", async () => {
    harness.userId = "outsider"
    await expect(requireSquadAccess("squad")).rejects.toMatchObject({ digest: expect.stringContaining("404") })
    harness.userId = "member"
    await expect(requireSquadAccess("squad", { role: "owner" })).rejects.toMatchObject({ digest: expect.stringContaining("404") })
    await expect(requireSquadAccess("nope")).rejects.toMatchObject({ digest: expect.stringContaining("404") })
    expect(await requireSquadAccess("squad")).toMatchObject({ squadId: 1, role: "member" })
    harness.userId = "owner"
    expect(await requireSquadAccess("squad", { role: "owner" })).toMatchObject({ role: "owner" })
  })
})
