import { getActiveTrackedPuuids } from "./tracked-players"
import { describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "./connection"
import { getDirectory, getWinPercents } from "./directory"
import { matches, matchPlayers, matchTeams, players } from "./schema"

function createDatabase() {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  db.insert(players).values([
    { puuid: "winner", riotId: "Winner#EU", region: "eu", isAdmin: true },
    { puuid: "mixed", riotId: "Mixed#EU", region: "eu" },
    { puuid: "idle", riotId: "Idle#EU", region: "eu" },
    { puuid: "gone", riotId: "Gone#EU", region: "eu", status: "removed" },
  ]).run()
  const addMatch = (matchId: string, seasonId: string, roundsWon: number, roundsLost: number, roster: string[], extra: Partial<typeof matches.$inferInsert> = {}) => {
    db.insert(matches).values({ matchId, queueId: "competitive", seasonId, startedAt: 1000, roundsPlayed: roundsWon + roundsLost, ...extra }).run()
    db.insert(matchTeams).values({ matchId, teamId: "Red", roundsWon, roundsLost, won: roundsWon > roundsLost }).run()
    db.insert(matchPlayers).values(roster.map((puuid) => ({
      matchId, puuid, riotId: puuid, teamId: "Red", score: 0, kills: 0, deaths: 0, assists: 0, headshots: 0, bodyshots: 0, legshots: 0, damageDealt: 0, damageReceived: 0,
    }))).run()
  }
  addMatch("win-s1", "s1", 13, 5, ["winner", "mixed", "gone"])
  addMatch("loss-s1", "s1", 4, 13, ["mixed", "gone"])
  addMatch("draw-s1", "s1", 12, 12, ["winner", "mixed"])
  addMatch("win-s2", "s2", 13, 9, ["mixed", "winner"])
  addMatch("remake-s2", "s2", 0, 8, ["winner"], { isRemake: true })
  addMatch("custom-s2", "s2", 0, 13, ["mixed"], { isCustom: true })
  addMatch("loss-s2", "s2", 2, 13, ["winner", "gone"])
  addMatch("unranked-win", "s1", 13, 0, ["mixed"], { queueId: "unrated" })
  return db
}

describe("getWinPercents", () => {
  const db = createDatabase()
  for (const queueId of ["competitive", "unrated", "deathmatch"]) {
    for (const seasonId of ["all", "s1", "s2", "missing"]) {
      it(`equals the Directory Win% for ${queueId} / ${seasonId}`, () => {
        const directoryEntries = getDirectory(db, getActiveTrackedPuuids(db), 0, queueId, seasonId)
        const winPercents = getWinPercents(db, ["winner", "mixed", "idle", "gone"], queueId, seasonId)
        for (const entry of directoryEntries) expect(winPercents.get(entry.puuid) ?? null).toBe(entry.winPercent)
      })
    }
  }

  it("fixture covers a drawn, an excluded, a removed and a Match-less player", () => {
    const entries = new Map(getDirectory(db, getActiveTrackedPuuids(db), 0, "competitive", "all").map((entry) => [entry.puuid, entry]))
    expect(entries.get("mixed")).toMatchObject({ wins: 2, losses: 1, draws: 1 })
    expect(entries.get("winner")).toMatchObject({ wins: 2, losses: 1, draws: 1 })
    expect(entries.get("idle")?.winPercent).toBeNull()
    expect(entries.has("gone")).toBe(false)
    expect(getWinPercents(db, ["idle"], "competitive", "all").get("idle") ?? null).toBeNull()
  })
})
