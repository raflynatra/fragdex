import { describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "./connection"
import { getSyncHealth, listAdminSquads, listFailedJobs } from "./admin-health"
import { squadApiKeys, squadMembers, squadPlayers, squads, syncJobs, users } from "./schema"

const NOW = 100 * 60 * 60 * 1000
const HOUR = 60 * 60 * 1000

function setup() {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  db.insert(users).values([{ id: "u1", name: "Ola", email: "ola@example.test", createdAt: new Date(0), updatedAt: new Date(0) }, { id: "u2", name: "Bo", email: "bo@example.test", createdAt: new Date(0), updatedAt: new Date(0) }]).run()
  db.insert(squads).values([{ id: 1, name: "Alpha", slug: "alpha", ownerUserId: "u1", createdAt: 5 }, { id: 2, name: "Beta", slug: "beta", createdAt: 6 }]).run()
  db.insert(squadMembers).values([{ squadId: 1, userId: "u1", role: "owner", joinedAt: 0 }, { squadId: 1, userId: "u2", role: "member", joinedAt: 0 }]).run()
  db.insert(squadPlayers).values([{ squadId: 1, puuid: "a", addedAt: 0 }, { squadId: 1, puuid: "b", status: "removed", addedAt: 0 }]).run()
  db.insert(squadApiKeys).values({ squadId: 1, ciphertext: "SECRET-CIPHER", iv: "SECRET-IV", authTag: "SECRET-TAG", last4: "abcd", status: "invalid", lastError: "403 forbidden" }).run()
  return db
}

describe("listAdminSquads", () => {
  it("returns counts, owner and key status without any key material", () => {
    const [alpha, beta] = listAdminSquads(setup())
    expect(alpha).toMatchObject({ name: "Alpha", ownerName: "Ola", memberCount: 2, activePlayerCount: 1, createdAt: 5, key: { status: "invalid", last4: "abcd", lastError: "403 forbidden" } })
    expect(beta).toMatchObject({ name: "Beta", ownerName: null, memberCount: 0, activePlayerCount: 0, key: null })
    expect(JSON.stringify([alpha, beta])).not.toMatch(/SECRET/)
  })
})

describe("sync health", () => {
  it("counts live jobs, 24 h outcomes, last sync and recent jobs with Squad names", () => {
    const db = setup()
    db.insert(syncJobs).values([
      { kind: "sync", status: "done", createdAt: NOW - 3 * HOUR, finishedAt: NOW - 2 * HOUR },
      { kind: "sync", status: "done", createdAt: NOW - 31 * HOUR, finishedAt: NOW - 30 * HOUR },
      { kind: "sync", status: "done", createdAt: NOW - 25 * HOUR, finishedAt: NOW - HOUR },
      { kind: "backfill", status: "failed", squadId: 1, error: "boom", createdAt: NOW - 2 * HOUR, finishedAt: NOW - HOUR },
      { kind: "verify_key", status: "failed", keySquadId: 2, createdAt: NOW - 4 * HOUR, finishedAt: NOW - 3 * HOUR },
      { kind: "sync", status: "failed", createdAt: NOW - 41 * HOUR, finishedAt: NOW - 40 * HOUR },
      // created 26 h ago, finished 2 h ago: not in the Sync health counts, still in Needs attention
      { kind: "sync", status: "failed", createdAt: NOW - 26 * HOUR, finishedAt: NOW - 2 * HOUR },
      { kind: "sync", status: "pending", createdAt: NOW },
      { kind: "sync", status: "running", createdAt: NOW },
    ]).run()
    const health = getSyncHealth(db, NOW)
    expect(health).toMatchObject({ lastSyncedAt: NOW - HOUR, pendingCount: 1, runningCount: 1, failedCount: 2, doneCount: 1 })
    expect(health.recentJobs).toHaveLength(9)
    expect(health.recentJobs.find((job) => job.kind === "backfill")).toMatchObject({ squadName: "Alpha", error: "boom" })
    expect(listFailedJobs(db, NOW)).toEqual([{ squadId: null, keySquadId: null }, { squadId: null, keySquadId: 2 }, { squadId: 1, keySquadId: null }])
  })
  it("has no last sync on an empty table", () => {
    expect(getSyncHealth(setup(), NOW)).toMatchObject({ lastSyncedAt: null, pendingCount: 0, failedCount: 0 })
  })
})
