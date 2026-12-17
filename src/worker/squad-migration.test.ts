import { describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { players, squadPlayers, squads } from "@/db/schema"
import { migrateLegacyPlayersIntoSquad, mirrorPlayerIntoLegacySquad } from "./squad-migration"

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

  it("mirrors Players-editor adds and removals into the migrated Squad only", () => {
    const db = setup()
    mirrorPlayerIntoLegacySquad(db, ["x"], "active") // no Squad yet: no-op
    expect(db.select().from(squadPlayers).all()).toEqual([])
    db.insert(players).values({ puuid: "a", riotId: "A#1", region: "eu" }).run()
    migrateLegacyPlayersIntoSquad(db)
    mirrorPlayerIntoLegacySquad(db, ["b"], "active", () => 5)
    mirrorPlayerIntoLegacySquad(db, ["a"], "removed", () => 7)
    expect(db.select().from(squadPlayers).all().map((row) => [row.puuid, row.status, row.removedAt])).toEqual([["a", "removed", 7], ["b", "active", null]])
    mirrorPlayerIntoLegacySquad(db, ["a"], "active")
    expect(db.select().from(squadPlayers).all().find((row) => row.puuid === "a")).toMatchObject({ status: "active", removedAt: null })
  })
})
