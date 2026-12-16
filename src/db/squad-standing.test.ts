import { getActiveTrackedPuuids } from "./tracked-players"
import { describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "./connection"
import { matches, matchPlayers, matchTeams, players } from "./schema"
import { getProfileStandings } from "./squad-standing"

const NOW = Date.parse("2026-11-20T12:00:00Z")

/** Each player plays `matchCount` Matches (own Match each, 20 Rounds) with the given score. */
function createDatabase(squad: Record<string, { matchCount: number; score: number }>) {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  for (const [puuid, { matchCount, score }] of Object.entries(squad)) {
    db.insert(players).values({ puuid, riotId: `${puuid}#EUW`, region: "eu" }).run()
    for (let index = 0; index < matchCount; index++) {
      const matchId = `${puuid}-${index}`
      db.insert(matches).values({ matchId, queueId: "competitive", seasonId: "act", startedAt: NOW + index, roundsPlayed: 20 }).run()
      db.insert(matchTeams).values({ matchId, teamId: "Red", roundsWon: 13, roundsLost: 7, won: true }).run()
      db.insert(matchPlayers).values({
        matchId, puuid, riotId: puuid, teamId: "Red", score, kills: 10, deaths: 10, assists: 0,
        headshots: 0, bodyshots: 0, legshots: 0, damageDealt: 2000, damageReceived: 0,
      }).run()
    }
  }
  return db
}

describe("getProfileStandings", () => {
  const db = createDatabase({ a: { matchCount: 10, score: 5000 }, b: { matchCount: 12, score: 5000 }, c: { matchCount: 10, score: 4000 }, rookie: { matchCount: 9, score: 9000 } })

  it("excludes players under 10 Matches from competing and gives them no standing", () => {
    expect(getProfileStandings(db, getActiveTrackedPuuids(db), NOW, "rookie", "competitive", "act")).toBeNull()
    expect(getProfileStandings(db, getActiveTrackedPuuids(db), NOW, "c", "competitive", "act")?.acs).toEqual({ position: 3, rankedCount: 3, isBest: false })
  })
  it("ties share the position", () => {
    expect(getProfileStandings(db, getActiveTrackedPuuids(db), NOW, "a", "competitive", "act")?.acs).toEqual({ position: 1, rankedCount: 3, isBest: true })
    expect(getProfileStandings(db, getActiveTrackedPuuids(db), NOW, "b", "competitive", "act")?.acs?.position).toBe(1)
  })
  it("has no Performance Score standing when nobody has one", () => {
    expect(getProfileStandings(db, getActiveTrackedPuuids(db), NOW, "a", "competitive", "act")?.performanceScore).toBeNull()
  })
})
