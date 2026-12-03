import { describe, expect, it } from "vitest"
import { getCompareAgentsMaps } from "./compare-agents-maps"
import { migrateDatabase, openDatabase } from "./connection"
import { getProfileAgents } from "./profile-agents"
import { getProfileMaps } from "./profile-maps"
import { matches, matchPlayers, matchTeams, players } from "./schema"

describe("getCompareAgentsMaps", () => {
  it("equals the Profile Agents (top 3) and Maps tab values per player", () => {
    const { db } = openDatabase(":memory:")
    migrateDatabase(db)
    const playedBy: Record<string, [string, string, number, number][]> = {
      p1: [["m1", "bind", 13, 5], ["m2", "bind", 5, 13], ["m3", "haven", 13, 9], ["m4", "ascent", 13, 0], ["m5", "ascent", 10, 10]],
      p2: [["m1", "bind", 13, 5], ["m3", "haven", 13, 9]],
    }
    const agents = ["jett", "sage", "reyna", "omen"]
    for (const puuid of Object.keys(playedBy)) db.insert(players).values({ puuid, riotId: `${puuid}#EUW`, region: "eu", isAdmin: puuid === "p1" }).run()
    for (const [matchId, mapId, roundsWon, roundsLost] of playedBy.p1) {
      db.insert(matches).values({ matchId, mapId, queueId: "competitive", seasonId: "act", startedAt: 1, roundsPlayed: roundsWon + roundsLost }).run()
      db.insert(matchTeams).values({ matchId, teamId: "Red", roundsWon, roundsLost, won: roundsWon > roundsLost }).run()
    }
    for (const [puuid, rows] of Object.entries(playedBy)) {
      rows.forEach(([matchId], index) => db.insert(matchPlayers).values({
        matchId, puuid, riotId: puuid, teamId: "Red", agentId: agents[index % agents.length], score: 100 * (index + 1), kills: 1, deaths: 1, assists: 0,
        headshots: 1, bodyshots: 1, legshots: 1, damageDealt: 50, damageReceived: 50,
      }).run())
    }
    const result = getCompareAgentsMaps(db, ["p2", "p1"], "competitive", "all")
    expect(result.map((entry) => entry.puuid)).toEqual(["p2", "p1"])
    for (const entry of result) {
      expect(entry.topAgents).toEqual(getProfileAgents(db, entry.puuid, "competitive", "all").slice(0, 3))
      expect(entry.maps).toEqual(getProfileMaps(db, entry.puuid, "competitive", "all"))
    }
    expect(result[1].topAgents).toHaveLength(3)
    expect(result[1].maps.map((map) => map.mapId)).toEqual(["ascent", "bind", "haven"])
  })
})
