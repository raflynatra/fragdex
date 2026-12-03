import { describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "./connection"
import { getProfileMaps, getProfileMapStats } from "./profile-maps"
import { matches, matchPlayers, matchTeams, players, rounds } from "./schema"

function createDatabase() {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  db.insert(players).values({ puuid: "p1", riotId: "Me#EUW", region: "eu", isAdmin: true }).run()
  const addMatch = (matchId: string, mapId: string | null, roundsWon: number, roundsLost: number, score = 0, extra: Partial<typeof matches.$inferInsert> = {}) => {
    db.insert(matches).values({ matchId, mapId, queueId: "competitive", seasonId: "act", startedAt: 100, roundsPlayed: roundsWon + roundsLost, ...extra }).run()
    db.insert(matchTeams).values({ matchId, teamId: "Red", roundsWon, roundsLost, won: roundsWon > roundsLost }).run()
    db.insert(matchPlayers).values({
      matchId, puuid: "p1", riotId: "p1", teamId: "Red", agentId: "jett", score, kills: 0, deaths: 0, assists: 0, headshots: 0, bodyshots: 0, legshots: 0,
      damageDealt: 0, damageReceived: 0,
    }).run()
    db.insert(matchPlayers).values({
      matchId, puuid: `e-${matchId}`, riotId: "e", teamId: "Blue", agentId: "sage", score: 0, kills: 0, deaths: 0, assists: 0, headshots: 0, bodyshots: 0, legshots: 0,
      damageDealt: 0, damageReceived: 0,
    }).run()
  }
  /** `attackers` is the attacking Team per Round (null: no side); the stored winning role follows from who won. */
  const addRounds = (matchId: string, winners: string[], attackers: (string | null)[]) => {
    db.insert(rounds).values(winners.map((winningTeam, index) => ({
      matchId, roundNo: index + 1, winningTeam,
      winningTeamRole: attackers[index] === null ? "None" : attackers[index] === winningTeam ? "Attacker" : "Defender",
    }))).run()
  }
  return { db, addMatch, addRounds }
}

describe("getProfileMapStats", () => {
  it("is empty without Matches", () => {
    expect(getProfileMapStats(createDatabase().db, "p1", "competitive", "all")).toEqual([])
  })

  it("matches hand-computed values per map (draw out of Win%, Excluded and other-Act Matches ignored, ties by map id)", () => {
    const { db, addMatch, addRounds } = createDatabase()
    // Bind: win 13-5 (18 Rounds, ACS 4500/18), loss 5-13 (18, 3600/18), draw 10-10 (20, 4000/20): 56 Rounds, 12100.
    addMatch("b1", "bind", 13, 5, 4500)
    addMatch("b2", "bind", 5, 13, 3600)
    addMatch("b3", "bind", 10, 10, 4000)
    // b1: Red attacks Rounds 1-12 (Red wins 8 of them) and defend 13-18 (Red wins 5 of 6): attack 8/12, defense 5/6.
    addRounds("b1", ["Red", "Red", "Red", "Red", "Red", "Red", "Red", "Red", "Blue", "Blue", "Blue", "Blue", "Red", "Red", "Red", "Red", "Red", "Blue"], Array.from({ length: 18 }, (_, index) => (index < 12 ? "Red" : "Blue")))
    // b2: Red attacks first half: Rounds 1-12 attack (Red wins 2 of 12), 13-18 defense (Red wins 3 of 6).
    addRounds("b2", Array.from({ length: 18 }, (_, index) => ([1, 2, 13, 14, 15].includes(index + 1) ? "Red" : "Blue")), Array.from({ length: 18 }, (_, index) => (index < 12 ? "Red" : "Blue")))
    // Ascent and Split tie on 1 Match: "ascent" first.
    addMatch("s1", "split", 13, 0, 3250)
    addMatch("a1", "ascent", 7, 13, 2000)
    addMatch("custom", "split", 13, 0, 9999, { isCustom: true })
    addMatch("remake", "split", 1, 0, 9999, { isRemake: true })
    addMatch("other-act", "split", 13, 0, 0, { seasonId: "old" })
    addMatch("no-map", null, 13, 0)

    const [bind, ascent, split] = getProfileMapStats(db, "p1", "competitive", "act")
    expect([bind.mapId, ascent.mapId, split.mapId]).toEqual(["bind", "ascent", "split"])
    expect(bind.matches).toBe(3)
    expect(bind.winPercent).toBe(50) // 1 W / (1 W + 1 L)
    expect(bind.acs).toBe(12100 / 56)
    // b1: 8/12 attack, 5/6 defense. b2 attack: Red wins Rounds 1, 2, 13, 14, 15: attack 2/12; defense (13-18) 3/6.
    expect(bind.attackWinPercent).toBe(((8 + 2) / 24) * 100)
    expect(bind.defenseWinPercent).toBe(((5 + 3) / 12) * 100)
    expect(split).toMatchObject({ matches: 1, winPercent: 100, acs: 3250 / 13, attackWinPercent: null, defenseWinPercent: null }) // no stored roles: no side
    expect(ascent).toMatchObject({ winPercent: 0 })
  })

  it("shows a null Win% when only draws were played", () => {
    const { db, addMatch } = createDatabase()
    addMatch("d", "bind", 10, 10)
    expect(getProfileMapStats(db, "p1", "competitive", "all")[0].winPercent).toBeNull()
  })
})

describe("getProfileMaps", () => {
  it("falls back to the map id as name when absent from the content cache", () => {
    const { db, addMatch } = createDatabase()
    addMatch("u", "mystery", 13, 0)
    expect(getProfileMaps(db, "p1", "competitive", "all")[0]).toMatchObject({ name: "mystery", thumbnailUrl: null, splashUrl: null })
  })
})
