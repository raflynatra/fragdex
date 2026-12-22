import { getActiveTrackedPuuids } from "./tracked-players"
import { describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "./connection"
import { getProfileHeroData, lookupProfile } from "./profile"
import { kills, matches, matchPlayers, playerAliases, players } from "./schema"

function createDatabase() {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  db.insert(players).values([
    { puuid: "p1", riotId: "New#EUW", region: "eu", isAdmin: true },
    { puuid: "p2", riotId: "Mate#EUW", region: "eu" },
    { puuid: "p3", riotId: "Gone#EUW", region: "eu", status: "removed" },
  ]).run()
  db.insert(playerAliases).values([
    { riotId: "new#euw", puuid: "p1", lastSeenAt: 1 },
    { riotId: "old#euw", puuid: "p1", lastSeenAt: 0 },
    { riotId: "gone#euw", puuid: "p3", lastSeenAt: 0 },
  ]).run()
  return db
}

describe("lookupProfile", () => {
  it("finds the current Riot ID case-insensitively", () => {
    const db = createDatabase()
    expect(lookupProfile(db, getActiveTrackedPuuids(db), "new-euw")).toEqual({ kind: "found", puuid: "p1", riotId: "New#EUW" })
  })
  it("redirects an old Riot ID to the current one", () => {
    const db = createDatabase()
    expect(lookupProfile(db, getActiveTrackedPuuids(db), "Old-EUW")).toEqual({ kind: "redirect", riotId: "New#EUW" })
  })
  it("is not found for unknown, removed or malformed", () => {
    const db = createDatabase()
    for (const segment of ["nobody-euw", "gone-euw", "garbage"]) expect(lookupProfile(db, getActiveTrackedPuuids(db), segment)).toEqual({ kind: "not-found" })
  })
})

describe("getProfileHeroData", () => {
  it("is empty without Matches", () => {
    const db = createDatabase()
    expect(getProfileHeroData(db, getActiveTrackedPuuids(db), "p1", "competitive", "all")).toEqual({
      peakTierId: null, lastMatch: null, tabCounts: { matches: 0, agents: 0, maps: 0, weapons: 0, teammates: 0 },
    })
  })

  it("derives peak, last Match and tab counts within the Act", () => {
    const db = createDatabase()
    const addMatch = (matchId: string, seasonId: string, startedAt: number, mapId: string, agentId: string, tierId: number) => {
      db.insert(matches).values({ matchId, queueId: "competitive", seasonId, mapId, startedAt, roundsPlayed: 20 }).run()
      for (const puuid of ["p1", "p2"]) {
        db.insert(matchPlayers).values({
          matchId, puuid, riotId: puuid, teamId: "Red", agentId, tierId, score: 0, kills: 0, deaths: 0, assists: 0,
          headshots: 0, bodyshots: 0, legshots: 0, damageDealt: 0, damageReceived: 0,
        }).run()
      }
    }
    addMatch("m1", "act-a", 100, "map1", "ag1", 15)
    addMatch("m2", "act-a", 200, "map2", "ag2", 12)
    addMatch("m3", "act-b", 300, "map3", "ag3", 20)
    // A Tracked Player only ever on the other Team is not a Teammate.
    db.insert(players).values({ puuid: "p4", riotId: "Foe#EUW", region: "eu" }).run()
    db.insert(matchPlayers).values({
      matchId: "m1", puuid: "p4", riotId: "p4", teamId: "Blue", score: 0, kills: 0, deaths: 0, assists: 0,
      headshots: 0, bodyshots: 0, legshots: 0, damageDealt: 0, damageReceived: 0,
    }).run()
    db.insert(kills).values([
      { matchId: "m1", roundNo: 1, timeMs: 1, killerPuuid: "p1", weaponId: "w1", weaponType: "Weapon" },
      { matchId: "m1", roundNo: 2, timeMs: 1, killerPuuid: "p1", weaponId: "w1", weaponType: "Weapon" },
      { matchId: "m1", roundNo: 3, timeMs: 1, killerPuuid: "p1", weaponId: "ability", weaponType: "Ability" },
    ]).run()
    expect(getProfileHeroData(db, getActiveTrackedPuuids(db), "p1", "competitive", "act-a")).toEqual({
      peakTierId: 15,
      lastMatch: { mapId: "map2", agentId: "ag2" },
      tabCounts: { matches: 2, agents: 2, maps: 2, weapons: 1, teammates: 1 },
    })
  })
})
