import { describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "./connection"
import { fillMatchPlayerFacts } from "@/worker/normalize/match-player-facts"
import { getFirstDeaths } from "./compare-stats"
import { getProfileOverviewStats, getRoundImpactStats } from "./profile-stats"
import { kills, matches, matchPlayers, players, rounds } from "./schema"

// Seeded pseudo-random fixture with messy kill timelines (same-timestamp kills, trades, team kills, self-kills,
// repeated victims, unknown killers, non-roster players, kills past roundsPlayed, solo-Team Modes).
// The snapshot pins every Overview and Round impact value so SQL rewrites cannot drift.
function seededRandom(seed: number) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

/** With `storeFacts` the stored round facts are filled through the real normalize helper; without, stats derive them from kills and rounds. */
function buildFixture(storeFacts: boolean) {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  const random = seededRandom(115)
  const pick = <Item,>(items: Item[]) => items[Math.floor(random() * items.length)]
  const puuids = Array.from({ length: 10 }, (_, index) => `p${index}`)
  db.insert(players).values(puuids.map((puuid) => ({ puuid, riotId: `${puuid}#EU`, region: "eu" }))).run()

  const addMatch = (matchId: string, queueId: string, startedAt: number, roundsPlayed: number, roster: { puuid: string; teamId: string }[], extra: Partial<typeof matches.$inferInsert>) => {
    db.insert(matches).values({ matchId, queueId, seasonId: pick(["s1", "s2"]), startedAt, roundsPlayed, ...extra }).run()
    db.insert(matchPlayers).values(roster.map(({ puuid, teamId }) => ({
      matchId, puuid, riotId: puuid, teamId, score: Math.floor(random() * 6000), kills: Math.floor(random() * 30), deaths: Math.floor(random() * 25),
      assists: 3, headshots: Math.floor(random() * 20), bodyshots: Math.floor(random() * 50), legshots: Math.floor(random() * 10),
      damageDealt: Math.floor(random() * 5000), damageReceived: 2000, performanceScore: random() < 0.7 ? Math.floor(random() * 400) : null,
    }))).run()
    const roundRows: (typeof rounds.$inferInsert)[] = []
    const killRows: (typeof kills.$inferInsert)[] = []
    for (let roundNo = 1; roundNo <= roundsPlayed + 1; roundNo++) {
      const everyone = [...roster.map((member) => member.puuid), "outsider"]
      const teamOf = new Map(roster.map((member) => [member.puuid, member.teamId]))
      const killCount = Math.floor(random() * 11)
      const dead = new Set<string>()
      for (let index = 0; index < killCount; index++) {
        const timeMs = Math.floor(random() * 9) * 500 + (random() < 0.2 ? 3000 : 0)
        const alive = everyone.filter((puuid) => !dead.has(puuid))
        const victim = random() < 0.05 ? null : random() < 0.1 ? pick(everyone) : pick(alive.length ? alive : everyone)
        const killer = random() < 0.04 ? null : random() < 0.06 ? victim : random() < 0.1 ? pick(everyone) : pick(everyone.filter((puuid) => teamOf.get(puuid) !== teamOf.get(victim ?? "")))
        if (victim) dead.add(victim)
        const assistants = random() < 0.4 ? [pick(everyone)] : random() < 0.2 ? [pick(everyone), pick(everyone)] : null
        killRows.push({ matchId, roundNo, timeMs, killerPuuid: killer, victimPuuid: victim, assistantPuuids: assistants })
      }
      const ceremony = pick(["CeremonyClutch", "CeremonyAce", null])
      roundRows.push({ matchId, roundNo, firstBloodPuuid: random() < 0.9 ? pick(everyone) : null, ceremony, ceremonyPuuid: ceremony ? pick(everyone) : null })
    }
    db.insert(rounds).values(roundRows).run()
    db.insert(kills).values(killRows).run()
  }

  for (let matchIndex = 0; matchIndex < 40; matchIndex++) {
    const shuffled = [...puuids].sort(() => random() - 0.5)
    const roster = shuffled.map((puuid, index) => ({ puuid, teamId: index < 5 ? "Red" : "Blue" }))
    addMatch(`m${matchIndex}`, "competitive", 1000 + matchIndex * 10 + (matchIndex % 7 === 0 ? 0 : 1000), 4 + Math.floor(random() * 4), roster, {
      isRemake: matchIndex % 17 === 5, isCustom: matchIndex % 19 === 7,
    })
  }
  for (let matchIndex = 0; matchIndex < 6; matchIndex++) {
    addMatch(`dm${matchIndex}`, "deathmatch", 5000 + matchIndex, 1, puuids.slice(0, 6).map((puuid) => ({ puuid, teamId: puuid })), {})
  }
  addMatch("short", "competitive", 9000, 3, [{ puuid: "p0", teamId: "Red" }, { puuid: "p1", teamId: "Blue" }], {})
  if (storeFacts) for (const { matchId } of db.select({ matchId: matches.matchId }).from(matches).all()) fillMatchPlayerFacts(db, matchId)
  return { db, puuids }
}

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
