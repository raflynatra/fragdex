import { getActiveTrackedPuuids } from "./tracked-players"
import { eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"
import { getAwards, rankAward, type Award } from "./awards"
import { getDirectory } from "./directory"
import { getMainAgentIds } from "@/content/cache"
import { migrateDatabase, openDatabase } from "./connection"
import { matches, matchPlayers, matchTeams, mmrHistory, players } from "./schema"

const NOW = Date.parse("2026-11-20T12:00:00Z")

interface PlayerStats { score: number; damage: number }
function createDatabase(statsByPuuid: Record<string, PlayerStats>) {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  for (const puuid of Object.keys(statsByPuuid)) db.insert(players).values({ puuid, riotId: `${puuid}#EUW`, region: "eu" }).run()
  let matchCounter = 0
  /** One 20-round Match won by everyone (single Red team); `excluded` makes it a custom game. */
  const addMatch = (puuidsInMatch: string[], rrByPuuid: Record<string, number> = {}, excluded = false) => {
    const matchId = `m${++matchCounter}`
    db.insert(matches).values({ matchId, queueId: "competitive", seasonId: "act", startedAt: NOW + matchCounter, roundsPlayed: 20, isCustom: excluded }).run()
    db.insert(matchTeams).values({ matchId, teamId: "Red", roundsWon: 13, roundsLost: 7, won: true }).run()
    for (const puuid of puuidsInMatch) {
      db.insert(matchPlayers).values({
        matchId, puuid, riotId: puuid, teamId: "Red", score: statsByPuuid[puuid].score, kills: 10, deaths: 10, assists: 0,
        headshots: 0, bodyshots: 0, legshots: 0, damageDealt: statsByPuuid[puuid].damage, damageReceived: 0,
      }).run()
      if (rrByPuuid[puuid] !== undefined) db.insert(mmrHistory).values({ puuid, matchId, rrChange: rrByPuuid[puuid], date: NOW + matchCounter }).run()
    }
  }
  return { db, addMatch }
}
const holderNames = (award: Award) => award.holders.map((holder) => holder.riotId).sort()
const chasingNames = (award: Award) => award.chasing.map((player) => player.riotId).sort()

describe("rankAward", () => {
  it("ties share the top and the runner-up is the next distinct value", () => {
    const award = rankAward("topFragger", [
      { puuid: "a", riotId: "A", agentId: null, value: 200 }, { puuid: "b", riotId: "B", agentId: "agent-b", value: 250 }, { puuid: "c", riotId: "C", agentId: null, value: 250 }, { puuid: "d", riotId: "D", agentId: null, value: null },
    ])
    expect(award).toMatchObject({ value: 250, chasingValue: 200 })
    expect(holderNames(award)).toEqual(["B", "C"])
    expect(chasingNames(award)).toEqual(["A"])
  })
  it("has no holder when nobody has a value", () => {
    expect(rankAward("climber", [{ puuid: "a", riotId: "A", agentId: null, value: null }])).toMatchObject({ holders: [], value: null, chasing: [] })
  })
})

describe("getAwards", () => {
  // A: ACS 250, ADR 100; B and C: ACS 200, ADR 150; D has 9 Matches and huge stats but does not compete.
  const stats = { a: { score: 5000, damage: 2000 }, b: { score: 4000, damage: 3000 }, c: { score: 4000, damage: 3000 }, d: { score: 9999, damage: 9999 } }

  function seed() {
    const { db, addMatch } = createDatabase(stats)
    for (let count = 0; count < 9; count++) addMatch(["a", "b", "c", "d"])
    addMatch(["a", "b", "c"], { a: 10, b: 5 }) // 10th Match for A, B, C; D stays at 9
    addMatch(["a"], { a: 10 }) // 11th Match for A only
    addMatch(["a"], { a: 500 }, true) // Excluded (custom): ignored entirely
    return db
  }

  it("returns each holder's main agent, null when none recorded", () => {
    const db = seed()
    db.update(matchPlayers).set({ agentId: "agent-x" }).where(eq(matchPlayers.puuid, "a")).run()
    const byKey = Object.fromEntries(getAwards(db, getActiveTrackedPuuids(db), NOW, "competitive", "act").awards.map((award) => [award.key, award]))
    expect(byKey.topFragger.holders).toEqual([{ puuid: "a", riotId: "a#EUW", agentId: "agent-x" }])
    expect(byKey.topFragger.chasing.map((player) => player.agentId)).toEqual([null, null])
  })

  it("ranks by stat with ties sharing, ignoring players under 10 Matches and Excluded Matches", () => {
    const db = seed()
    const { awards, rankedCount, unranked } = getAwards(db, getActiveTrackedPuuids(db), NOW, "competitive", "act")
    const byKey = Object.fromEntries(awards.map((award) => [award.key, award]))
    expect(rankedCount).toBe(3)
    expect(unranked).toEqual([{ puuid: "d", riotId: "d#EUW", matchCount: 9 }])
    expect(awards).toHaveLength(9)

    // ACS: A scores 5000 x 11 over 220 rounds = 250; B and C 200.
    expect(holderNames(byKey.topFragger)).toEqual(["a#EUW"])
    expect(byKey.topFragger).toMatchObject({ value: 250, chasingValue: 200 })
    expect(chasingNames(byKey.topFragger)).toEqual(["b#EUW", "c#EUW"])
    // ADR: A 2000/20 = 100; B and C 3000/20 = 150 tie and share it.
    expect(holderNames(byKey.damageDealer)).toEqual(["b#EUW", "c#EUW"])
    expect(byKey.damageDealer).toMatchObject({ value: 150, chasingValue: 100 })
    expect(chasingNames(byKey.damageDealer)).toEqual(["a#EUW"])
    // Grinder: A 11 Matches (the custom one is Excluded), B and C 10.
    expect(byKey.grinder).toMatchObject({ value: 11, chasingValue: 10 })
    expect(holderNames(byKey.grinder)).toEqual(["a#EUW"])
    // Everybody won every Match: Winner is a three-way tie, no runner-up.
    expect(holderNames(byKey.winner)).toEqual(["a#EUW", "b#EUW", "c#EUW"])
    expect(byKey.winner.chasing).toEqual([])
    // No First Bloods or Clutches stored: count Awards have no holder.
    expect(byKey.opener.holders).toEqual([])
    expect(byKey.clutchMaster.holders).toEqual([])
  })

  it("is the same with Home's shared Directory entries and main agents", () => {
    const db = seed()
    const tracked = getActiveTrackedPuuids(db)
    const shared = getAwards(db, tracked, NOW, "competitive", "act", getDirectory(db, tracked, NOW, "competitive", "act"), getMainAgentIds(db, "act", "competitive", tracked))
    expect(shared).toEqual(getAwards(db, tracked, NOW, "competitive", "act"))
  })

  it("Climber sums tracked RR only: C has none and does not compete; Excluded RR is ignored", () => {
    const db = seed()
    const climber = getAwards(db, getActiveTrackedPuuids(db), NOW, "competitive", "act").awards.find((award) => award.key === "climber")!
    expect(holderNames(climber)).toEqual(["a#EUW"])
    expect(climber).toMatchObject({ value: 20, chasingValue: 5 }) // A: 10 + 10; B: 5
    expect(chasingNames(climber)).toEqual(["b#EUW"])
  })

  it("Climber has no holder without any RR data", () => {
    const { db, addMatch } = createDatabase(stats)
    for (let count = 0; count < 10; count++) addMatch(["a", "b", "c"])
    expect(getAwards(db, getActiveTrackedPuuids(db), NOW, "competitive", "act").awards.find((award) => award.key === "climber")!.holders).toEqual([])
  })

  it("is empty with fewer than 3 ranked players", () => {
    const { db, addMatch } = createDatabase(stats)
    for (let count = 0; count < 10; count++) addMatch(["a", "b"])
    for (let count = 0; count < 3; count++) addMatch(["c"])
    expect(getAwards(db, getActiveTrackedPuuids(db), NOW, "competitive", "act")).toMatchObject({ awards: [], rankedCount: 2, unranked: [{ puuid: "c", matchCount: 3 }, { puuid: "d", matchCount: 0 }] })
  })
})
