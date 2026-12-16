import { getActiveTrackedPuuids } from "./tracked-players"
import { describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "./connection"
import { getRecentMatches } from "./recent-matches"
import { matches, matchPlayers, matchTeams, players } from "./schema"

function createDatabase() {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  db.insert(players).values({ puuid: "p1", riotId: "One#EUW", region: "eu", isAdmin: true }).run()
  db.insert(players).values({ puuid: "p2", riotId: "Two#EUW", region: "eu" }).run()
  db.insert(players).values({ puuid: "p3", riotId: "Gone#EUW", region: "eu", status: "removed" }).run()
  return db
}

function addMatch(
  db: ReturnType<typeof createDatabase>,
  matchId: string,
  startedAt: number,
  extra: Partial<typeof matches.$inferInsert> = {},
  squad: string[] = ["p1"],
  roundsWon = 13,
  roundsLost = 5,
) {
  db.insert(matches).values({ matchId, queueId: "competitive", seasonId: "act", startedAt, roundsPlayed: 18, mapId: "map1", ...extra }).run()
  db.insert(matchTeams).values({ matchId, teamId: "Red", roundsWon, roundsLost, won: roundsWon > roundsLost }).run()
  db.insert(matchTeams).values({ matchId, teamId: "Blue", roundsWon: roundsLost, roundsLost: roundsWon, won: roundsLost > roundsWon }).run()
  for (const puuid of squad) {
    db.insert(matchPlayers).values({
      matchId, puuid, riotId: puuid, teamId: "Red", agentId: `agent-${puuid}`, score: 0, kills: 0, deaths: 0, assists: 0,
      headshots: 0, bodyshots: 0, legshots: 0, damageDealt: 0, damageReceived: 0,
    }).run()
  }
}

describe("getRecentMatches", () => {
  it("lists newest first with result, score and squad (Admin first), without removed players", () => {
    const db = createDatabase()
    addMatch(db, "old", 1000)
    addMatch(db, "new", 2000, {}, ["p3", "p2", "p1"], 5, 13)
    const recent = getRecentMatches(db, getActiveTrackedPuuids(db), "competitive", "all")
    expect(recent.map((match) => match.matchId)).toEqual(["new", "old"])
    expect(recent[0]).toMatchObject({ result: "L", roundsWon: 5, roundsLost: 13, mapId: "map1" })
    expect(recent[0].squad.map((member) => member.puuid)).toEqual(["p1", "p2"])
    expect(recent[0].squad[0].agentId).toBe("agent-p1")
  })

  it("filters by Mode and Act", () => {
    const db = createDatabase()
    addMatch(db, "comp", 1000)
    addMatch(db, "other-act", 2000, { seasonId: "older" })
    addMatch(db, "unrated", 3000, { queueId: "unrated" })
    expect(getRecentMatches(db, getActiveTrackedPuuids(db), "competitive", "act").map((match) => match.matchId)).toEqual(["comp"])
    expect(getRecentMatches(db, getActiveTrackedPuuids(db), "competitive", "all").map((match) => match.matchId)).toEqual(["other-act", "comp"])
    expect(getRecentMatches(db, getActiveTrackedPuuids(db), "unrated", "all").map((match) => match.matchId)).toEqual(["unrated"])
  })

  it("never lists Excluded Matches", () => {
    const db = createDatabase()
    addMatch(db, "ok", 1000)
    addMatch(db, "remake", 2000, { isRemake: true })
    addMatch(db, "custom", 3000, { isCustom: true })
    expect(getRecentMatches(db, getActiveTrackedPuuids(db)).map((match) => match.matchId)).toEqual(["ok"])
  })

  it("honours the limit and is empty without Matches", () => {
    const db = createDatabase()
    expect(getRecentMatches(db, getActiveTrackedPuuids(db))).toEqual([])
    for (let index = 0; index < 5; index++) addMatch(db, `m${index}`, 1000 + index)
    expect(getRecentMatches(db, getActiveTrackedPuuids(db), "competitive", "all", 3).map((match) => match.matchId)).toEqual(["m4", "m3", "m2"])
  })

  it("orders Matches with the same startedAt deterministically (matchId desc)", () => {
    const db = createDatabase()
    addMatch(db, "a", 1000)
    addMatch(db, "c", 1000)
    addMatch(db, "b", 1000)
    expect(getRecentMatches(db, getActiveTrackedPuuids(db)).map((match) => match.matchId)).toEqual(["c", "b", "a"])
    expect(getRecentMatches(db, getActiveTrackedPuuids(db), "competitive", "all", 2).map((match) => match.matchId)).toEqual(["c", "b"])
  })

  it("reports a Draw and a Match without a map", () => {
    const db = createDatabase()
    addMatch(db, "draw", 1000, { mapId: null }, ["p1"], 12, 12)
    expect(getRecentMatches(db, getActiveTrackedPuuids(db))[0]).toMatchObject({ result: "D", mapId: null })
  })

  it("gives a squad Team tie to the Admin's Team, one row for players on opposite Teams", () => {
    const db = createDatabase()
    addMatch(db, "split", 1000, {}, ["p1"], 13, 5)
    db.insert(matchPlayers).values({
      matchId: "split", puuid: "p2", riotId: "p2", teamId: "Blue", agentId: "agent-p2", score: 0, kills: 0, deaths: 0, assists: 0,
      headshots: 0, bodyshots: 0, legshots: 0, damageDealt: 0, damageReceived: 0,
    }).run()
    const recent = getRecentMatches(db, getActiveTrackedPuuids(db))
    expect(recent).toHaveLength(1)
    expect(recent[0]).toMatchObject({ result: "W", roundsWon: 13, roundsLost: 5 })
    expect(recent[0].squad.map((member) => member.puuid)).toEqual(["p1", "p2"])
  })
})
