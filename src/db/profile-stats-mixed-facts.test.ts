import { getActiveTrackedPuuids } from "./tracked-players"
import { and, eq, notInArray } from "drizzle-orm"
import { describe, expect, it } from "vitest"
import { fillMatchPlayerFacts } from "@/worker/normalize/match-player-facts"
import { getFirstDeaths } from "./compare-stats"
import { getProfileMapStats } from "./profile-maps"
import { getProfileOverviewStats, getRoundImpactStats } from "./profile-stats"
import { buildFixture } from "./profile-stats-fixture"
import { getRecords } from "./records"
import { matches, matchPlayers, matchTeams, rounds } from "./schema"

// The characterization fixture has no maps, Teams or Round winners, which Maps and Records need: add them deterministically.
function buildMixedFixture() {
  const { db, puuids } = buildFixture(false)
  const competitiveMatchIds = db.select({ matchId: matches.matchId }).from(matches).where(eq(matches.queueId, "competitive")).all().map((match) => match.matchId)
  competitiveMatchIds.forEach((matchId, matchIndex) => {
    db.update(matches).set({ mapId: ["ascent", "bind", "haven"][matchIndex % 3] }).where(eq(matches.matchId, matchId)).run()
    const redRounds = 3 + (matchIndex % 4)
    const blueRounds = matchIndex % 5 === 0 ? redRounds : 7 - (matchIndex % 3)
    db.insert(matchTeams).values([
      { matchId, teamId: "Red", roundsWon: redRounds, roundsLost: blueRounds, won: redRounds > blueRounds },
      { matchId, teamId: "Blue", roundsWon: blueRounds, roundsLost: redRounds, won: blueRounds > redRounds },
    ]).run()
    for (const { roundNo } of db.select({ roundNo: rounds.roundNo }).from(rounds).where(eq(rounds.matchId, matchId)).all()) {
      db.update(rounds).set({ winningTeam: (roundNo + matchIndex) % 3 === 0 ? "Blue" : "Red", winningTeamRole: ["Attacker", "Defender", "None"][(roundNo * 7 + matchIndex) % 3] })
        .where(and(eq(rounds.matchId, matchId), eq(rounds.roundNo, roundNo))).run()
    }
  })
  const matchIds = db.select({ matchId: matches.matchId }).from(matches).all().map((match) => match.matchId)
  return { db, puuids, matchIds }
}

const unfilledFacts = {
  kastRounds: null, clutchesPlayed: null, clutchesWon: null, firstBloods: null, firstDeaths: null, threeKills: null, fourKills: null, fiveKills: null,
  attackRoundsWon: null, attackRoundsPlayed: null, defenseRoundsWon: null, defenseRoundsPlayed: null,
}

describe("stats with only some Matches' round facts filled", () => {
  const { db, puuids, matchIds } = buildMixedFixture()
  const queueSeasons = [["competitive", "all"], ["competitive", "s1"], ["competitive", "s2"], ["deathmatch", "all"]] as const

  const snapshotStats = () => ({
    perPlayer: puuids.map((puuid) => queueSeasons.map(([queueId, seasonId]) => ({
      overview: getProfileOverviewStats(db, puuid, queueId, seasonId),
      impact: getRoundImpactStats(db, puuid, queueId, seasonId),
      firstDeaths: getFirstDeaths(db, puuid, queueId, seasonId),
      maps: getProfileMapStats(db, puuid, queueId, seasonId),
    }))),
    records: [getRecords(db, getActiveTrackedPuuids(db), "competitive"), getRecords(db, getActiveTrackedPuuids(db), "deathmatch")],
  })

  for (const matchId of matchIds) fillMatchPlayerFacts(db, matchId)
  const fullyFilled = snapshotStats()

  it("fixture exercises first deaths, Maps sides and Records", () => {
    expect(puuids.some((puuid) => getFirstDeaths(db, puuid, "competitive", "all") > 0)).toBe(true)
    expect(puuids.some((puuid) => getProfileMapStats(db, puuid, "competitive", "all").some((map) => map.attackWinPercent !== null))).toBe(true)
    expect(fullyFilled.records[0].mostKills).not.toBeNull()
  })

  const subsets: [string, (matchId: string, matchIndex: number) => boolean][] = [
    ["none filled", () => false],
    ["every other Match filled", (_matchId, matchIndex) => matchIndex % 2 === 0],
    ["a third filled", (_matchId, matchIndex) => matchIndex % 3 === 0],
    ["all filled", () => true],
  ]
  for (const [name, isFilled] of subsets) {
    it(`${name} equals the fully filled result`, () => {
      for (const matchId of matchIds) fillMatchPlayerFacts(db, matchId)
      const filledMatchIds = matchIds.filter(isFilled)
      db.update(matchPlayers).set(unfilledFacts).where(notInArray(matchPlayers.matchId, filledMatchIds)).run()
      const unfilledCount = db.select({ matchId: matchPlayers.matchId }).from(matchPlayers).where(notInArray(matchPlayers.matchId, filledMatchIds)).all().length
      expect(unfilledCount > 0).toBe(filledMatchIds.length < matchIds.length)
      expect(snapshotStats()).toEqual(fullyFilled)
    })
  }
})
