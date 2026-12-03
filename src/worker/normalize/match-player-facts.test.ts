import { eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { getProfileMapStats } from "@/db/profile-maps"
import { matchPlayers } from "@/db/schema"
import { backfillMatchPlayerFacts } from "./match-player-facts"
import { normalizeMatch } from "./normalize"
import { rebuildAll } from "./rebuild"
import { storeRawMatch } from "./raw-store"
import { buildMatch } from "./test-match"

function setup() {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  storeRawMatch(db, "m1", buildMatch("m1"))
  normalizeMatch(db, "m1")
  return db
}
const factsOf = (db: ReturnType<typeof setup>, puuid: string) => db.select().from(matchPlayers).where(eq(matchPlayers.puuid, puuid)).get()!

describe("per-Match round facts on match_players", () => {
  it("normalize fills them from the Match's kills and rounds", () => {
    const db = setup()
    // R1: p0 kills p1 (assists p2, p4), R2: p2 kills p3; Rounds' first blood is p1, Clutch ceremony is p0.
    expect(factsOf(db, "p0")).toMatchObject({ kastRounds: 2, clutchesWon: 2, firstBloods: 0, firstDeaths: 0, threeKills: 0 })
    expect(factsOf(db, "p1")).toMatchObject({ firstBloods: 2, firstDeaths: 1, kastRounds: 1 })
    expect(factsOf(db, "p3")).toMatchObject({ firstDeaths: 1, kastRounds: 1 })
  })

  it("stores side Rounds from the winning team role (R1 Red attacked and won, R2 Red defended and won)", () => {
    const db = setup()
    expect(factsOf(db, "p0")).toMatchObject({ attackRoundsWon: 1, attackRoundsPlayed: 1, defenseRoundsWon: 1, defenseRoundsPlayed: 1 })
    expect(factsOf(db, "p1")).toMatchObject({ attackRoundsWon: 0, attackRoundsPlayed: 1, defenseRoundsWon: 0, defenseRoundsPlayed: 1 })
  })

  it("Maps tab side win rates are the same from stored side Rounds and from rounds", () => {
    const db = setup()
    const stored = getProfileMapStats(db, "p0", "competitive", "all")
    expect(stored[0].attackWinPercent).toBe(100)
    db.update(matchPlayers).set({ kastRounds: null }).run()
    expect(getProfileMapStats(db, "p0", "competitive", "all")).toEqual(stored)
  })

  it("backfill fills Matches without facts and rebuildAll repopulates them", () => {
    const db = setup()
    const before = JSON.stringify(db.select().from(matchPlayers).all())
    const wipe = () => db.update(matchPlayers).set({ kastRounds: null, clutchesPlayed: null, clutchesWon: null, firstBloods: null, firstDeaths: null, threeKills: null, fourKills: null, fiveKills: null, attackRoundsWon: null, attackRoundsPlayed: null, defenseRoundsWon: null, defenseRoundsPlayed: null }).run()
    wipe()
    expect(backfillMatchPlayerFacts(db)).toBe(1)
    expect(backfillMatchPlayerFacts(db)).toBe(0)
    expect(JSON.stringify(db.select().from(matchPlayers).all())).toBe(before)
    wipe()
    rebuildAll(db)
    expect(JSON.stringify(db.select().from(matchPlayers).all())).toBe(before)
  })
})
