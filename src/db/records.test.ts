import { getActiveTrackedPuuids } from "./tracked-players"
import { eq } from "drizzle-orm"
import { afterEach, describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "./connection"
import { getRecords } from "./records"
import { matches, matchPlayers, matchTeams, mmrHistory, players, rounds } from "./schema"

const originalTimeZone = process.env.TZ
afterEach(() => {
  if (originalTimeZone === undefined) delete process.env.TZ
  else process.env.TZ = originalTimeZone
})

const HOUR = 3_600_000
const DAY_START = Date.parse("2026-11-20T08:00:00Z")

function createDatabase() {
  process.env.TZ = "UTC"
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  db.insert(players).values({ puuid: "p1", riotId: "One#EUW", region: "eu", isAdmin: true }).run()
  db.insert(players).values({ puuid: "p2", riotId: "Two#EUW", region: "eu" }).run()
  db.insert(players).values({ puuid: "gone", riotId: "Gone#EUW", region: "eu", status: "removed" }).run()
  return db
}

interface MatchOptions { agentId?: string; puuid?: string; kills?: number; score?: number; won?: boolean; rr?: number; custom?: boolean; firstBloods?: number }
function addMatch(db: ReturnType<typeof createDatabase>, matchId: string, startedAt: number, options: MatchOptions = {}) {
  const { agentId, puuid = "p1", kills = 10, score = 4000, won = true, rr, custom = false, firstBloods = 0 } = options
  db.insert(matches).values({ matchId, queueId: "competitive", startedAt, roundsPlayed: 20, isCustom: custom }).run()
  db.insert(matchTeams).values({ matchId, teamId: "Red", roundsWon: won ? 13 : 7, roundsLost: won ? 7 : 13, won }).run()
  db.insert(matchPlayers).values({
    matchId, puuid, agentId, riotId: "x", teamId: "Red", score, kills, deaths: 0, assists: 0,
    headshots: 0, bodyshots: 0, legshots: 0, damageDealt: 0, damageReceived: 0,
  }).run()
  for (let roundNo = 1; roundNo <= firstBloods; roundNo++) db.insert(rounds).values({ matchId, roundNo, firstBloodPuuid: puuid }).run()
  if (rr !== undefined) db.insert(mmrHistory).values({ puuid, matchId, rrChange: rr, date: startedAt }).run()
}

describe("getRecords", () => {
  it("is all null with no Matches", () => {
    const db = createDatabase()
    expect(Object.values(getRecords(db, getActiveTrackedPuuids(db))).every((record) => record === null)).toBe(true)
  })

  it("picks the best Match per stat, ignoring Excluded Matches and removed players", () => {
    const db = createDatabase()
    addMatch(db, "a", DAY_START, { kills: 20, score: 5000, firstBloods: 3 })
    addMatch(db, "b", DAY_START + HOUR, { puuid: "p2", kills: 25, score: 6000, firstBloods: 5 })
    addMatch(db, "custom", DAY_START + 2 * HOUR, { kills: 40, score: 9000, custom: true })
    addMatch(db, "gone", DAY_START + 3 * HOUR, { puuid: "gone", kills: 40 })
    const records = getRecords(db, getActiveTrackedPuuids(db))
    expect(records.mostKills).toMatchObject({ matchId: "b", riotId: "Two#EUW", value: 25 })
    expect(records.highestAcs).toMatchObject({ matchId: "b", value: 300 })
    expect(records.mostFirstBloods).toMatchObject({ matchId: "b", value: 5 })
  })

  it("carries the holder's most played agent across Matches, null when none", () => {
    const db = createDatabase()
    addMatch(db, "a", DAY_START, { agentId: "jett", kills: 30 })
    addMatch(db, "b", DAY_START + HOUR, { agentId: "sage" })
    addMatch(db, "c", DAY_START + 2 * HOUR, { agentId: "sage" })
    addMatch(db, "d", DAY_START + 3 * HOUR, { puuid: "p2", kills: 5 })
    const records = getRecords(db, getActiveTrackedPuuids(db))
    expect(records.mostKills).toMatchObject({ riotId: "One#EUW", agentId: "sage" })
    expect(records.mostFirstBloods?.agentId).toBe("sage")
  })

  it("sums RR per player per day and links the day's biggest gain", () => {
    const db = createDatabase()
    addMatch(db, "d1a", DAY_START, { rr: 10 })
    addMatch(db, "d1b", DAY_START + HOUR, { rr: 25 })
    addMatch(db, "d1c", DAY_START + 2 * HOUR, { rr: -5 })
    addMatch(db, "d2", DAY_START + 24 * HOUR, { rr: 20 })
    expect(getRecords(db, getActiveTrackedPuuids(db)).bestDayRr).toMatchObject({ matchId: "d1b", value: 30 })
  })

  it("has no best day without positive tracked RR", () => {
    const db = createDatabase()
    addMatch(db, "m", DAY_START, { rr: -10 })
    addMatch(db, "n", DAY_START + HOUR)
    expect(getRecords(db, getActiveTrackedPuuids(db)).bestDayRr).toBeNull()
  })

  it("counts the longest consecutive wins per player, linking the last win", () => {
    const db = createDatabase()
    addMatch(db, "w1", DAY_START)
    addMatch(db, "w2", DAY_START + HOUR)
    addMatch(db, "l", DAY_START + 2 * HOUR, { won: false })
    addMatch(db, "w3", DAY_START + 3 * HOUR)
    addMatch(db, "w4", DAY_START + 4 * HOUR)
    addMatch(db, "w5", DAY_START + 5 * HOUR)
    addMatch(db, "o1", DAY_START + 6 * HOUR, { puuid: "p2" })
    expect(getRecords(db, getActiveTrackedPuuids(db)).longestWinStreak).toMatchObject({ matchId: "w5", riotId: "One#EUW", value: 3 })
  })
})

describe("getRecords edge cases", () => {
  it("keeps the earliest Match on ties", () => {
    const db = createDatabase()
    addMatch(db, "first", DAY_START, { kills: 20 })
    addMatch(db, "second", DAY_START + HOUR, { puuid: "p2", kills: 20 })
    expect(getRecords(db, getActiveTrackedPuuids(db)).mostKills).toMatchObject({ matchId: "first" })
  })

  it("ends a win streak on a draw", () => {
    const db = createDatabase()
    addMatch(db, "w1", DAY_START)
    addMatch(db, "w2", DAY_START + HOUR)
    addMatch(db, "draw", DAY_START + 2 * HOUR)
    db.update(matchTeams).set({ won: false, roundsWon: 12, roundsLost: 12 }).where(eq(matchTeams.matchId, "draw")).run()
    addMatch(db, "w3", DAY_START + 3 * HOUR)
    expect(getRecords(db, getActiveTrackedPuuids(db)).longestWinStreak).toMatchObject({ matchId: "w2", value: 2 })
  })

  it("does not show a best day with net 0 or negative RR", () => {
    const db = createDatabase()
    addMatch(db, "a", DAY_START, { rr: 15 })
    addMatch(db, "b", DAY_START + HOUR, { rr: -15 })
    addMatch(db, "c", DAY_START + 24 * HOUR, { puuid: "p2", rr: -20 })
    expect(getRecords(db, getActiveTrackedPuuids(db)).bestDayRr).toBeNull()
  })

  it("groups days in the local time zone", () => {
    const db = createDatabase()
    process.env.TZ = "Asia/Jakarta" // UTC+7: 20:00Z and 10:00Z next day are the same local day
    addMatch(db, "late", Date.parse("2026-11-20T20:00:00Z"), { rr: 10 })
    addMatch(db, "early", Date.parse("2026-11-21T10:00:00Z"), { rr: 10 })
    expect(getRecords(db, getActiveTrackedPuuids(db)).bestDayRr).toMatchObject({ value: 20 })
  })
})
