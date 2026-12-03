import { describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "./connection"
import { getPairStats } from "./compare-pairs"
import { matches, matchPlayers, matchTeams } from "./schema"

function seed() {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  let startedAt = 0
  const addMatch = (matchId: string, teams: { Red: number; Blue: number }, seats: [string, "Red" | "Blue", string | null][], extra: object = {}) => {
    db.insert(matches).values({ matchId, queueId: "competitive", seasonId: "act", startedAt: ++startedAt, roundsPlayed: 20, ...extra }).run()
    db.insert(matchTeams).values([
      { matchId, teamId: "Red", roundsWon: teams.Red, roundsLost: teams.Blue, won: teams.Red > teams.Blue },
      { matchId, teamId: "Blue", roundsWon: teams.Blue, roundsLost: teams.Red, won: teams.Blue > teams.Red },
    ]).run()
    for (const [puuid, teamId, partyId] of seats) {
      db.insert(matchPlayers).values({ matchId, puuid, riotId: puuid, teamId, partyId, score: 0, kills: 0, deaths: 0, assists: 0, headshots: 0, bodyshots: 0, legshots: 0, damageDealt: 0, damageReceived: 0 }).run()
    }
  }
  return { db, addMatch }
}

describe("getPairStats", () => {
  it("5 players give 10 pairs", () => {
    const { db } = seed()
    expect(getPairStats(db, ["a", "b", "c", "d", "e"], "competitive", "all")).toHaveLength(10)
  })

  it("separates same Party, same Team without Party, and opposing Teams; sorts by Matches together", () => {
    const { db, addMatch } = seed()
    addMatch("m1", { Red: 13, Blue: 5 }, [["a", "Red", "p1"], ["b", "Red", "p1"], ["c", "Blue", null]])
    addMatch("m2", { Red: 6, Blue: 13 }, [["a", "Red", "p2"], ["b", "Red", "p2"], ["c", "Red", "p3"]]) // a-b together loss; a-c same Team, other Party: neither
    addMatch("m3", { Red: 13, Blue: 11 }, [["a", "Red", null], ["b", "Red", null], ["c", "Blue", null]]) // null parties: not together
    addMatch("m4", { Red: 13, Blue: 13 }, [["a", "Red", "p4"], ["c", "Blue", "p5"]]) // draw H2H
    addMatch("m5", { Red: 13, Blue: 0 }, [["a", "Red", "p6"], ["b", "Red", "p6"]], { isCustom: true }) // excluded
    const [first, second, third] = getPairStats(db, ["c", "a", "b"], "competitive", "all")
    expect([first.a, first.b]).toEqual(["a", "b"])
    const pairAB = [first, second, third].find((pair) => pair.a === "a" && pair.b === "b")!
    expect(pairAB.together).toMatchObject({ matches: 2, wins: 1, losses: 1 })
    expect(pairAB.headToHead.matches).toBe(0)
    expect(pairAB.together.latest.map((match) => match.matchId)).toEqual(["m2", "m1"])
    const pairCA = [first, second, third].find((pair) => pair.a === "c" && pair.b === "a")!
    expect(pairCA.together.matches).toBe(0)
    // c's side: m1 loss, m3 loss, m4 draw (m2 same Team)
    expect(pairCA.headToHead).toMatchObject({ matches: 3, wins: 0, losses: 2 })
    expect(pairCA.headToHead.latest.map((match) => match.result)).toEqual(["D", "L", "L"])
    expect(getPairStats(db, ["a", "b"], "competitive", "all")[0].together.matches).toBe(2)
  })

  it("keeps the latest 5 Matches only", () => {
    const { db, addMatch } = seed()
    for (let index = 0; index < 7; index++) addMatch(`m${index}`, { Red: 13, Blue: 1 }, [["a", "Red", "p"], ["b", "Red", "p"]])
    const [pair] = getPairStats(db, ["a", "b"], "competitive", "all")
    expect(pair.together.matches).toBe(7)
    expect(pair.together.latest.map((match) => match.matchId)).toEqual(["m6", "m5", "m4", "m3", "m2"])
  })
})
