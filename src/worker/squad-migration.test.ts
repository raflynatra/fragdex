import { describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { players, squadPlayers, squads } from "@/db/schema"
import { decryptApiKey } from "@/lib/api-key-crypto"
import { squadApiKeys, syncJobs, users } from "@/db/schema"
import { migrateEnvApiKeyIntoFirstSquad, migrateLegacyPlayersIntoSquad } from "./squad-migration"

function setup() {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  return db
}

describe("legacy migration into the first Squad", () => {
  it("does nothing without legacy players", () => {
    const db = setup()
    expect(migrateLegacyPlayersIntoSquad(db)).toBe(false)
    expect(db.select().from(squads).all()).toEqual([])
  })

  it("creates the unowned Squad with every player, keeping removal times, and a second run changes nothing", () => {
    const db = setup()
    db.insert(players).values([
      { puuid: "a", riotId: "A#1", region: "eu" },
      { puuid: "gone", riotId: "G#1", region: "eu", status: "removed", removedAt: 1234 },
    ]).run()
    expect(migrateLegacyPlayersIntoSquad(db, () => 99)).toBe(true)
    const squadsBefore = db.select().from(squads).all()
    const squadPlayersBefore = db.select().from(squadPlayers).all()
    expect(squadsBefore).toMatchObject([{ name: "Squad", slug: "squad", ownerUserId: null, inviteToken: null }])
    expect(squadPlayersBefore.map((row) => [row.puuid, row.status, row.removedAt])).toEqual([["a", "active", null], ["gone", "removed", 1234]])

    db.insert(players).values({ puuid: "late", riotId: "L#1", region: "eu" }).run()
    expect(migrateLegacyPlayersIntoSquad(db, () => 200)).toBe(false)
    expect(db.select().from(squads).all()).toEqual(squadsBefore)
    expect(db.select().from(squadPlayers).all()).toEqual(squadPlayersBefore)
  })

})

describe("legacy env key migration", () => {
  const withSquad = (ownerUserId: string | null = null) => {
    const db = setup()
    db.insert(squads).values({ id: 3, name: "Squad", slug: "squad", ownerUserId, createdAt: 0 }).run()
    return db
  }

  it("encrypts the env key into the first Squad as checking, queues a verify, and a second run changes nothing", () => {
    const db = withSquad()
    expect(migrateEnvApiKeyIntoFirstSquad(db, " HDEV-legacy-1234 ", "secret", () => 5)).toBe(true)
    const stored = db.select().from(squadApiKeys).get()!
    expect(stored).toMatchObject({ squadId: 3, last4: "1234", status: "checking" })
    expect(JSON.stringify(stored)).not.toContain("HDEV-legacy")
    expect(decryptApiKey(stored, "secret")).toBe("HDEV-legacy-1234")
    expect(db.select().from(syncJobs).all()).toMatchObject([{ kind: "verify_key", squadId: 3 }])

    expect(migrateEnvApiKeyIntoFirstSquad(db, "HDEV-other-9999", "secret")).toBe(false)
    expect(db.select().from(squadApiKeys).all()).toEqual([stored])
    expect(db.select().from(syncJobs).all()).toHaveLength(1)
  })

  it("does nothing without an env key, without a Squad, or once the Squad has an Owner", () => {
    expect(migrateEnvApiKeyIntoFirstSquad(withSquad(), undefined, "secret")).toBe(false)
    expect(migrateEnvApiKeyIntoFirstSquad(withSquad(), "  ", "secret")).toBe(false)
    expect(migrateEnvApiKeyIntoFirstSquad(setup(), "HDEV-x", "secret")).toBe(false)
    const claimed = withSquad()
    claimed.insert(users).values({ id: "u", name: "u", email: "u@example.test", createdAt: new Date(0), updatedAt: new Date(0) }).run()
    claimed.update(squads).set({ ownerUserId: "u" }).run()
    expect(migrateEnvApiKeyIntoFirstSquad(claimed, "HDEV-x", "secret")).toBe(false)
    expect(claimed.select().from(squadApiKeys).all()).toEqual([])
  })
})
