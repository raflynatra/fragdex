import { describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "./connection"
import { getProfileMatches } from "./profile-matches"
import { matches, matchPlayers, matchTeams, mmrHistory, players } from "./schema"

describe("getProfileMatches", () => {
  it("lists counted Matches newest first with ACS, result and tracked RR only", () => {
    const { db } = openDatabase(":memory:")
    migrateDatabase(db)
    db.insert(players).values({ puuid: "p1", riotId: "Me#EUW", region: "eu", isAdmin: true }).run()
    const add = (matchId: string, startedAt: number, roundsWon: number, roundsLost: number, extra: Partial<typeof matches.$inferInsert> = {}) => {
      db.insert(matches).values({ matchId, queueId: "competitive", seasonId: "act", startedAt, roundsPlayed: 20, ...extra }).run()
      db.insert(matchTeams).values({ matchId, teamId: "Red", roundsWon, roundsLost, won: roundsWon > roundsLost }).run()
      db.insert(matchPlayers).values({ matchId, puuid: "p1", riotId: "p1", teamId: "Red", agentId: "jett", score: 4000, kills: 0, deaths: 0, assists: 0, headshots: 0, bodyshots: 0, legshots: 0, damageDealt: 0, damageReceived: 0 }).run()
    }
    add("old", 100, 13, 7)
    add("new", 200, 7, 13)
    add("custom", 300, 13, 0, { isCustom: true })
    db.insert(mmrHistory).values({ puuid: "p1", matchId: "new", rrChange: -12, date: 200 }).run()

    const rows = getProfileMatches(db, "p1", "competitive", "all")
    expect(rows.map((row) => row.matchId)).toEqual(["new", "old"])
    expect(rows[0]).toMatchObject({ result: "L", acs: 200, rrChange: -12, agentId: "jett" })
    expect(rows[1].rrChange).toBeNull()
    expect(getProfileMatches(db, "p1", "competitive", "all", 1)).toHaveLength(1)
  })
})
