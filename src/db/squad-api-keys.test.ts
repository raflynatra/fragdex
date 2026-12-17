import { eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "./connection"
import { players, squadApiKeys, squadPlayers, squads } from "./schema"
import { getSquadApiKeyView, hasValidApiKey, isSquadSyncPaused, removeSquadApiKey, saveSquadApiKey } from "./squad-api-keys"

function setup() {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  db.insert(squads).values([{ id: 1, name: "One", slug: "one", createdAt: 0 }, { id: 2, name: "Two", slug: "two", createdAt: 0 }, { id: 3, name: "Three", slug: "three", createdAt: 0 }]).run()
  db.insert(players).values([{ puuid: "shared", riotId: "S#1", region: "eu" }, { puuid: "solo", riotId: "T#1", region: "eu" }]).run()
  db.insert(squadPlayers).values([{ squadId: 1, puuid: "shared", addedAt: 0 }, { squadId: 2, puuid: "shared", addedAt: 0 }, { squadId: 3, puuid: "solo", addedAt: 0 }]).run()
  return db
}
const setStatus = (db: ReturnType<typeof setup>, squadId: number, status: "checking" | "valid" | "invalid") => db.update(squadApiKeys).set({ status }).where(eq(squadApiKeys.squadId, squadId)).run()

describe("Squad API Key reads", () => {
  it("returns only last4, status, lastError and checkedAt, or null without a key", () => {
    const db = setup()
    expect(getSquadApiKeyView(db, 1)).toBeNull()
    saveSquadApiKey(db, 1, "HDEV-secret-1234", "secret")
    const view = getSquadApiKeyView(db, 1)
    expect(view).toEqual({ last4: "1234", status: "checking", lastError: null, checkedAt: null })
    expect(JSON.stringify(view)).not.toContain("HDEV")
  })

  it("remove deletes the row", () => {
    const db = setup()
    saveSquadApiKey(db, 1, "HDEV-secret-1234", "secret")
    removeSquadApiKey(db, 1)
    expect(getSquadApiKeyView(db, 1)).toBeNull()
  })

  it("hasValidApiKey is true only for a valid own key", () => {
    const db = setup()
    saveSquadApiKey(db, 1, "HDEV-secret-1234", "secret")
    expect(hasValidApiKey(db, 1)).toBe(false)
    setStatus(db, 1, "valid")
    expect(hasValidApiKey(db, 1)).toBe(true)
    expect(hasValidApiKey(db, 2)).toBe(false)
  })

  it("Syncs are paused when no valid key covers the Squad's players; another Squad's key on a shared player lifts it", () => {
    const db = setup()
    expect(isSquadSyncPaused(db, 1)).toBe(true) // no key at all
    saveSquadApiKey(db, 2, "HDEV-secret-2222", "secret")
    expect(isSquadSyncPaused(db, 1)).toBe(true) // checking is not valid
    setStatus(db, 2, "valid")
    expect(isSquadSyncPaused(db, 1)).toBe(false) // Squad 2 tracks the shared player
    expect(isSquadSyncPaused(db, 3)).toBe(true) // Squad 2 does not track Squad 3's player
    setStatus(db, 2, "invalid")
    expect(isSquadSyncPaused(db, 1)).toBe(true)
  })
})
