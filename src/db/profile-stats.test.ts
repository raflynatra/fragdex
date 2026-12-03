import { describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "./connection"
import { countClutchesPlayed, countKastRounds, getProfileOverviewStats, getRoundImpactStats, type KillEvent } from "./profile-stats"
import { kills, matches, matchPlayers, players, rounds } from "./schema"

function kill(roundNo: number, timeMs: number, killerPuuid: string, victimPuuid: string, assistantPuuids: string[] = []): KillEvent {
  return { roundNo, timeMs, killerPuuid, victimPuuid, assistantPuuids }
}

describe("countKastRounds (3 s trade window)", () => {
  const team = new Set(["p1", "p2"])
  it("counts Kill, Assist, Survive and Trade rounds; not a late or enemy trade", () => {
    const matchKills = [
      kill(1, 5000, "p1", "e1"), // R1: kill (and p1 dies later)
      kill(1, 9000, "e1x", "p1"),
      kill(2, 4000, "p2", "e1", ["p1"]), // R2: assist
      kill(2, 6000, "e2", "p1"),
      kill(3, 1000, "e1", "p1"), // R3: traded by teammate 2500 ms later
      kill(3, 3500, "p2", "e1"),
      kill(4, 1000, "e1", "p1"), // R4: teammate kill 3500 ms later is too late
      kill(4, 4500, "p2", "e1"),
      kill(5, 1000, "e1", "p1"), // R5: an enemy killing the killer is no trade
      kill(5, 2000, "e2", "e1"),
      // R6: survives without any kill
    ]
    expect(countKastRounds("p1", 6, matchKills, team)).toBe(4)
  })
  it("counts a trade at exactly 3000 ms", () => {
    expect(countKastRounds("p1", 1, [kill(1, 1000, "e1", "p1"), kill(1, 4000, "p2", "e1")], team)).toBe(1)
  })
})

function createDatabase() {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  db.insert(players).values([
    { puuid: "p1", riotId: "Me#EUW", region: "eu", isAdmin: true },
    { puuid: "p2", riotId: "Mate#EUW", region: "eu" },
  ]).run()
  const addMatch = (matchId: string, startedAt: number, roundsPlayed: number, own: Partial<typeof matchPlayers.$inferInsert>, extra: Partial<typeof matches.$inferInsert> = {}) => {
    db.insert(matches).values({ matchId, queueId: "competitive", seasonId: "act", startedAt, roundsPlayed, ...extra }).run()
    for (const [puuid, teamId] of [["p1", "Red"], ["p2", "Red"], ["e1", "Blue"]]) {
      db.insert(matchPlayers).values({
        matchId, puuid, riotId: puuid, teamId, score: 0, kills: 0, deaths: 0, assists: 0, headshots: 0, bodyshots: 0, legshots: 0,
        damageDealt: 0, damageReceived: 0, ...(puuid === "p1" ? own : {}),
      }).run()
    }
  }
  return { db, addMatch }
}

describe("getProfileOverviewStats", () => {
  it("is all zero division / missing without Matches", () => {
    const { db } = createDatabase()
    const stats = getProfileOverviewStats(db, "p1", "competitive", "all")
    for (const stat of Object.values(stats)) expect(stat).toEqual({ value: null, series: [] })
  })

  it("matches hand-computed values (surrender divides by 7 Rounds, Excluded and other-Mode Matches ignored)", () => {
    const { db, addMatch } = createDatabase()
    // m1: 4 Rounds, ACS 1000/4 = 250, KAST 3/4.
    addMatch("m1", 100, 4, { score: 1000, kills: 4, deaths: 2, damageDealt: 500, headshots: 3, bodyshots: 6, legshots: 1, performanceScore: 300 })
    // m2: 1-6 surrender, 7 real Rounds (not 14): ACS 1400/7 = 200, no deaths, no shots, no Performance Score.
    addMatch("m2", 200, 7, { score: 1400, kills: 3, deaths: 0, damageDealt: 700 }, { endedBySurrender: true })
    addMatch("custom", 300, 10, { score: 9999, kills: 99 }, { isCustom: true })
    addMatch("remake", 310, 2, { score: 9999, kills: 99 }, { isRemake: true })
    addMatch("unrated", 320, 10, { score: 9999, kills: 99 }, { queueId: "unrated" })
    const kill = (matchId: string, roundNo: number, timeMs: number, killerPuuid: string, victimPuuid: string, assistantPuuids: string[] = []) =>
      ({ matchId, roundNo, timeMs, killerPuuid, victimPuuid, assistantPuuids })
    db.insert(kills).values([
      kill("m1", 1, 1000, "p1", "e1"),
      kill("m1", 2, 1000, "p2", "e1", ["p1"]),
      kill("m1", 3, 1000, "e1", "p1"), kill("m1", 3, 3500, "p2", "e1"),
      kill("m1", 4, 1000, "e1", "p1"), kill("m1", 4, 4500, "p2", "e1"),
    ]).run()

    const stats = getProfileOverviewStats(db, "p1", "competitive", "all")
    expect(stats.acs.value).toBeCloseTo(2400 / 11)
    expect(stats.acs.series).toEqual([250, 200])
    expect(stats.performanceScore).toEqual({ value: 300, series: [300] })
    expect(stats.kd.value).toBeCloseTo(7 / 2)
    expect(stats.kd.series).toEqual([2]) // m2 has no deaths: zero division, no point
    expect(stats.adr.value).toBeCloseTo(1200 / 11)
    expect(stats.hsPercent).toEqual({ value: 30, series: [30] }) // m2 has no shots
    expect(stats.kast.value).toBeCloseTo((10 / 11) * 100) // (3 + 7) / 11
    expect(stats.kast.series).toEqual([75, 100])
  })

  it("filters by Act", () => {
    const { db, addMatch } = createDatabase()
    addMatch("a", 100, 10, { score: 1000 }, { seasonId: "old" })
    addMatch("b", 200, 10, { score: 2000 })
    expect(getProfileOverviewStats(db, "p1", "competitive", "act").acs.value).toBe(200)
  })

  it("averages Performance Score only over Matches that have it", () => {
    const { db, addMatch } = createDatabase()
    addMatch("a", 100, 10, { performanceScore: 200 })
    addMatch("b", 200, 10, { performanceScore: 400 })
    addMatch("c", 300, 10, {})
    expect(getProfileOverviewStats(db, "p1", "competitive", "all").performanceScore).toEqual({ value: 300, series: [200, 400] })
  })
})

describe("getRoundImpactStats", () => {
  it("is all zero without Matches", () => {
    const { db } = createDatabase()
    expect(getRoundImpactStats(db, "p1", "competitive", "all")).toEqual({ firstBloods: 0, clutchesWon: 0, clutchesPlayed: 0, multiKills: { threeK: 0, fourK: 0, fiveK: 0 } })
  })

  it("counts First Bloods, Clutches won and 3K/4K/5K Rounds; Excluded Matches ignored", () => {
    const { db, addMatch } = createDatabase()
    addMatch("m1", 100, 6, {})
    addMatch("excluded", 200, 6, {}, { isRemake: true })
    db.insert(rounds).values([
      { matchId: "m1", roundNo: 1, firstBloodPuuid: "p1", ceremony: "CeremonyClutch", ceremonyPuuid: "p1" },
      { matchId: "m1", roundNo: 2, firstBloodPuuid: "p1", ceremony: "CeremonyClutch", ceremonyPuuid: "p2" }, // mate's clutch
      { matchId: "m1", roundNo: 3, firstBloodPuuid: "e1", ceremony: "CeremonyTeamAce", ceremonyPuuid: "p1" }, // not a clutch
      { matchId: "excluded", roundNo: 1, firstBloodPuuid: "p1", ceremony: "CeremonyClutch", ceremonyPuuid: "p1" },
    ]).run()
    const killsIn = (matchId: string, roundNo: number, killCount: number) =>
      Array.from({ length: killCount }, (_, index) => ({ matchId, roundNo, timeMs: 1000 * (index + 1), killerPuuid: "p1", victimPuuid: `v${index}` }))
    db.insert(kills).values([
      ...killsIn("m1", 1, 2), // 2K: not counted
      ...killsIn("m1", 2, 3),
      ...killsIn("m1", 3, 4),
      ...killsIn("m1", 4, 5),
      ...killsIn("m1", 5, 3),
      ...killsIn("excluded", 1, 5),
    ]).run()
    // won clutch without a kill-timeline clutch: played is clamped up to won
    expect(getRoundImpactStats(db, "p1", "competitive", "all")).toEqual({ firstBloods: 2, clutchesWon: 1, clutchesPlayed: 1, multiKills: { threeK: 2, fourK: 1, fiveK: 1 } })
  })

  it("does not count self-kills or team kills toward multi-kills", () => {
    const { db, addMatch } = createDatabase()
    addMatch("m1", 100, 6, {})
    db.insert(kills).values([
      { matchId: "m1", roundNo: 1, timeMs: 1000, killerPuuid: "p1", victimPuuid: "e1" },
      { matchId: "m1", roundNo: 1, timeMs: 2000, killerPuuid: "p1", victimPuuid: "v1" },
      { matchId: "m1", roundNo: 1, timeMs: 3000, killerPuuid: "p1", victimPuuid: "p1" }, // self-kill
      { matchId: "m1", roundNo: 2, timeMs: 1000, killerPuuid: "p1", victimPuuid: "e1" },
      { matchId: "m1", roundNo: 2, timeMs: 2000, killerPuuid: "p1", victimPuuid: "v1" },
      { matchId: "m1", roundNo: 2, timeMs: 3000, killerPuuid: "p1", victimPuuid: "p2" }, // team kill
    ]).run()
    expect(getRoundImpactStats(db, "p1", "competitive", "all").multiKills).toEqual({ threeK: 0, fourK: 0, fiveK: 0 })
  })
})

describe("countClutchesPlayed", () => {
  const team = new Set(["p1", "p2", "p3"])
  const enemies = new Set(["e1", "e2", "e3"])
  const count = (roundsPlayed: number, matchKills: KillEvent[]) => countClutchesPlayed("p1", roundsPlayed, matchKills, team, enemies)

  it("counts won and lost clutches once per Round, not Rounds with teammates alive or without kills", () => {
    expect(count(4, [
      kill(1, 1000, "e1", "p2"), kill(1, 3000, "e1", "p3"), kill(1, 4000, "p1", "e1"), kill(1, 5000, "p1", "e2"), // R1: 1v3 won
      kill(2, 1000, "e1", "p2"), kill(2, 2000, "e2", "p3"), kill(2, 3000, "e3", "p1"), // R2: 1v3 lost
      kill(3, 1000, "e1", "p2"), kill(3, 2000, "p1", "e1"), // R3: p3 alive throughout
      // R4: no kills
    ])).toBe(2)
  })
  it("counts a 1v1", () => {
    expect(count(1, [kill(1, 1000, "p1", "e1"), kill(1, 2000, "p1", "e2"), kill(1, 3000, "e3", "p2"), kill(1, 4000, "e3", "p3")])).toBe(1)
  })
  it("does not count dying with the last teammate, or a last teammate dying as the last opponent does", () => {
    expect(count(1, [kill(1, 1000, "e1", "p2"), kill(1, 2000, "e1", "p3"), kill(1, 2000, "e2", "p1")])).toBe(0)
    expect(count(1, [kill(1, 1000, "p1", "e1"), kill(1, 2000, "p1", "e2"), kill(1, 3000, "p1", "e3"), kill(1, 3000, "e3", "p2"), kill(1, 3500, "e3", "p3")])).toBe(0)
  })
  it("ignores padded Rounds beyond roundsPlayed", () => {
    expect(count(1, [kill(2, 1000, "e1", "p2"), kill(2, 2000, "e1", "p3")])).toBe(0)
  })
  it("replays from the database with the Teams of that Match; Excluded Matches ignored", () => {
    const { db, addMatch } = createDatabase()
    addMatch("m1", 100, 2, {})
    addMatch("excluded", 200, 2, {}, { isRemake: true })
    db.insert(kills).values([
      { matchId: "m1", roundNo: 1, timeMs: 1000, killerPuuid: "e1", victimPuuid: "p2" }, // p1 vs e1 -> clutch
      { matchId: "m1", roundNo: 3, timeMs: 1000, killerPuuid: "e1", victimPuuid: "p2" }, // beyond roundsPlayed
      { matchId: "excluded", roundNo: 1, timeMs: 1000, killerPuuid: "e1", victimPuuid: "p2" },
    ]).run()
    expect(getRoundImpactStats(db, "p1", "competitive", "all").clutchesPlayed).toBe(1)
  })
})
