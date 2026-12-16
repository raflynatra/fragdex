import { getActiveTrackedPuuids } from "./tracked-players"
import { eq } from "drizzle-orm"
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
      db.insert(matchPlayers).values({ matchId, puuid: "p1", riotId: "p1", teamId: "Red", agentId: "jett", score: 4000, kills: 10, deaths: 5, assists: 3, headshots: 1, bodyshots: 3, legshots: 0, damageDealt: 3000, partyId: "party", damageReceived: 0 }).run()
    }
    add("old", 100, 13, 7)
    add("new", 200, 7, 13)
    add("custom", 300, 13, 0, { isCustom: true })
    db.insert(players).values({ puuid: "p2", riotId: "Mate#EUW", region: "eu" }).run()
    db.insert(matchPlayers).values({ matchId: "new", puuid: "p2", riotId: "p2", teamId: "Red", partyId: "party", agentId: "sova", score: 0, kills: 0, deaths: 0, assists: 0, headshots: 0, bodyshots: 0, legshots: 0, damageDealt: 0, damageReceived: 0 }).run()
    db.update(matches).set({ mvpPuuid: "p1" }).where(eq(matches.matchId, "new")).run()
    db.insert(mmrHistory).values({ puuid: "p1", matchId: "new", rrChange: -12, date: 200 }).run()

    const rows = getProfileMatches(db, getActiveTrackedPuuids(db), "p1", "competitive", "all")
    expect(rows.map((row) => row.matchId)).toEqual(["new", "old"])
    expect(rows[0]).toMatchObject({ result: "L", acs: 200, rrChange: -12, agentId: "jett", kills: 10, deaths: 5, assists: 3, adr: 150, hsPercent: 25, isMvp: true, partyTeammates: [{ puuid: "p2", agentId: "sova" }] })
    expect(rows[1]).toMatchObject({ isMvp: false, partyTeammates: [] })
    expect(rows[1].rrChange).toBeNull()
    expect(getProfileMatches(db, getActiveTrackedPuuids(db), "p1", "competitive", "all", 1)).toHaveLength(1)
  })
})
