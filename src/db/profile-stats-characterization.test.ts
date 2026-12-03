import { describe, expect, it } from "vitest"
import { buildFixture } from "./profile-stats-fixture"
import { getFirstDeaths } from "./compare-stats"
import { getProfileOverviewStats, getRoundImpactStats } from "./profile-stats"

describe("Overview and Round impact stats on a messy fixture (characterization)", () => {
  const { db, puuids } = buildFixture(true)
  for (const [queueId, seasonId] of [["competitive", "all"], ["competitive", "s1"], ["competitive", "s2"], ["deathmatch", "all"]] as const) {
    it(`${queueId} / ${seasonId}`, () => {
      const result = Object.fromEntries(puuids.map((puuid) => [puuid, {
        overview: getProfileOverviewStats(db, puuid, queueId, seasonId),
        impact: getRoundImpactStats(db, puuid, queueId, seasonId),
      }]))
      expect(JSON.stringify(result, null, 1)).toMatchSnapshot()
    })
  }
  it("fixture exercises clutches, multi-kills and KAST", () => {
    const impact = puuids.map((puuid) => getRoundImpactStats(db, puuid, "competitive", "all"))
    expect(impact.some((stats) => stats.clutchesPlayed > stats.clutchesWon)).toBe(true)
    expect(impact.some((stats) => stats.multiKills.threeK > 0)).toBe(true)
    const kastValues = puuids.map((puuid) => getProfileOverviewStats(db, puuid, "competitive", "all").kast.value!)
    expect(new Set(kastValues).size).toBeGreaterThan(5)
    expect(getRoundImpactStats(db, "p0", "deathmatch", "all").clutchesPlayed).toBeGreaterThanOrEqual(0)
  })

  it("stored round facts give the same numbers as deriving them from kills and rounds", () => {
    const derived = buildFixture(false).db
    for (const [queueId, seasonId] of [["competitive", "all"], ["competitive", "s1"], ["deathmatch", "all"]] as const) {
      for (const puuid of puuids) {
        expect(getRoundImpactStats(db, puuid, queueId, seasonId)).toEqual(getRoundImpactStats(derived, puuid, queueId, seasonId))
        expect(getProfileOverviewStats(db, puuid, queueId, seasonId)).toEqual(getProfileOverviewStats(derived, puuid, queueId, seasonId))
        expect(getFirstDeaths(db, puuid, queueId, seasonId)).toBe(getFirstDeaths(derived, puuid, queueId, seasonId))
      }
    }
    expect(puuids.some((puuid) => getFirstDeaths(db, puuid, "competitive", "all") > 0)).toBe(true)
  })
})
