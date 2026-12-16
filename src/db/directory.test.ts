import { getActiveTrackedPuuids } from "./tracked-players"
import { afterEach, describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "./connection"
import { getDirectory } from "./directory"
import { matches, matchPlayers, matchTeams, mmrHistory, players } from "./schema"

const NOW = Date.parse("2026-12-01T12:00:00Z")
const HOUR = 3_600_000
const originalTimeZone = process.env.TZ
afterEach(() => {
  if (originalTimeZone === undefined) delete process.env.TZ
  else process.env.TZ = originalTimeZone
})

function createDatabase() {
  process.env.TZ = "UTC"
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  db.insert(players).values({ puuid: "p1", riotId: "One#EUW", region: "eu", isAdmin: true }).run()
  db.insert(players).values({ puuid: "p2", riotId: "Two#EUW", region: "eu" }).run()
  return db
}

function addMatch(db: ReturnType<typeof createDatabase>, matchId: string, startedAt: number, roundsWon: number, roundsLost: number, rrChange: number | null = null) {
  db.insert(matches).values({ matchId, queueId: "competitive", seasonId: "act", startedAt, roundsPlayed: 20 }).run()
  db.insert(matchTeams).values({ matchId, teamId: "Red", roundsWon, roundsLost, won: roundsWon > roundsLost }).run()
  db.insert(matchPlayers).values({
    matchId, puuid: "p1", riotId: "One#EUW", teamId: "Red", score: 0, kills: 0, deaths: 0, assists: 0,
    headshots: 0, bodyshots: 0, legshots: 0, damageDealt: 0, damageReceived: 0, tierId: 12,
  }).run()
  if (rrChange !== null) db.insert(mmrHistory).values({ puuid: "p1", matchId, rr: 40, rrChange, tierId: 13, date: startedAt }).run()
}

describe("getDirectory", () => {
  it("is empty with no players' Matches, Admin first", () => {
    const db = createDatabase()
    const entries = getDirectory(db, getActiveTrackedPuuids(db), NOW, "competitive", "all")
    expect(entries.map((entry) => entry.riotId)).toEqual(["One#EUW", "Two#EUW"])
    expect(entries[0]).toMatchObject({ matchCount: 0, winPercent: null, lastTen: [], today: null, lastPlayedAt: null, rank: null })
  })

  it("computes Win% without draws, today's W-L with RR, and keeps older Matches as last played", () => {
    const db = createDatabase()
    addMatch(db, "old-win", NOW - 48 * HOUR, 13, 5)
    addMatch(db, "draw", NOW - 30 * HOUR, 12, 12)
    addMatch(db, "today-win", NOW - 3 * HOUR, 13, 8, 20)
    addMatch(db, "today-loss", NOW - 1 * HOUR, 5, 13, -15)
    const admin = getDirectory(db, getActiveTrackedPuuids(db), NOW, "competitive", "all")[0]
    expect(admin).toMatchObject({ wins: 2, losses: 1, draws: 1, matchCount: 4, today: { wins: 1, losses: 1, rrChange: 5 } })
    expect(admin.winPercent).toBeCloseTo(66.67, 1)
    expect(admin.lastTen).toEqual(["L", "W", "D", "W"])
    expect(admin.rank).toEqual({ tierId: 13, rr: 40, isPeak: false })
  })

  it("has no today badge when the last Match was yesterday", () => {
    const db = createDatabase()
    addMatch(db, "yesterday", Date.parse("2026-11-30T23:00:00Z"), 13, 5)
    const admin = getDirectory(db, getActiveTrackedPuuids(db), NOW, "competitive", "all")[0]
    expect(admin.today).toBeNull()
    expect(admin.lastPlayedAt).toBe(Date.parse("2026-11-30T23:00:00Z"))
  })

  it("shows the peak tier for a past Act", () => {
    const db = createDatabase()
    addMatch(db, "m", NOW - HOUR, 13, 5, 10)
    expect(getDirectory(db, getActiveTrackedPuuids(db), NOW, "competitive", "act", "newer-act")[0].rank).toEqual({ tierId: 12, rr: null, isPeak: true })
  })
})
