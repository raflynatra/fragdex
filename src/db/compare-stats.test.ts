import { describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "./connection"
import { getFirstDeaths } from "./compare-stats"
import { kills, matches, matchPlayers, players } from "./schema"

describe("getFirstDeaths", () => {
  it("counts Rounds where the earliest Kill's victim is the player, counted Matches only", () => {
    const { db } = openDatabase(":memory:")
    migrateDatabase(db)
    db.insert(players).values({ puuid: "p1", riotId: "Me#EUW", region: "eu", isAdmin: true }).run()
    for (const [matchId, extra] of [["m1", {}], ["m2", { isCustom: true }]] as const) {
      db.insert(matches).values({ matchId, queueId: "competitive", seasonId: "act", startedAt: 1, roundsPlayed: 3, ...extra }).run()
      db.insert(matchPlayers).values({
        matchId, puuid: "p1", riotId: "p1", teamId: "Red", score: 0, kills: 0, deaths: 0, assists: 0, headshots: 0, bodyshots: 0, legshots: 0, damageDealt: 0, damageReceived: 0,
      }).run()
    }
    const kill = (matchId: string, roundNo: number, timeMs: number, killerPuuid: string, victimPuuid: string) => ({ matchId, roundNo, timeMs, killerPuuid, victimPuuid })
    db.insert(kills).values([
      kill("m1", 1, 5000, "e1", "p1"), // R1: p1 dies at 5000 but e2 died first at 1000: not a first death
      kill("m1", 1, 1000, "p2", "e2"),
      kill("m1", 2, 2000, "e1", "p1"), // R2: p1 dies first
      kill("m1", 3, 1000, "p1", "e1"), kill("m1", 3, 2000, "e2", "p1"), // R3: p1 dies second
      kill("m2", 1, 1000, "e1", "p1"), // custom Match ignored
    ]).run()
    expect(getFirstDeaths(db, "p1", "competitive", "all")).toBe(1)
  })

  it("breaks a same-time_ms tie by insertion order", () => {
    const { db } = openDatabase(":memory:")
    migrateDatabase(db)
    db.insert(players).values({ puuid: "p1", riotId: "Me#EUW", region: "eu", isAdmin: true }).run()
    db.insert(matches).values({ matchId: "m1", queueId: "competitive", seasonId: "act", startedAt: 1, roundsPlayed: 1 }).run()
    db.insert(matchPlayers).values({
      matchId: "m1", puuid: "p1", riotId: "p1", teamId: "Red", score: 0, kills: 0, deaths: 0, assists: 0, headshots: 0, bodyshots: 0, legshots: 0, damageDealt: 0, damageReceived: 0,
    }).run()
    db.insert(kills).values([
      { matchId: "m1", roundNo: 1, timeMs: 1000, killerPuuid: "e1", victimPuuid: "p1" },
      { matchId: "m1", roundNo: 1, timeMs: 1000, killerPuuid: "p1", victimPuuid: "e1" },
    ]).run()
    expect(getFirstDeaths(db, "p1", "competitive", "all")).toBe(1)
  })
})
