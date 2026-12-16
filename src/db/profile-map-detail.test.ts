import { getActiveTrackedPuuids } from "./tracked-players"
import { describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "./connection"
import { getProfileMapDetail } from "./profile-maps"
import { getProfileMatches } from "./profile-matches"
import { matches, matchPlayers, matchTeams, mmrHistory, players } from "./schema"

interface MatchSpec {
  matchId: string
  mapId?: string
  roundsWon: number
  roundsLost: number
  agentId: string
  kills: number
  deaths: number
  damage: number
  headshots: number
  bodyshots: number
  legshots: number
  /** Other player in the same Party as p1 (any status). */
  partyWith?: string
  rrChange?: number
  extra?: Partial<typeof matches.$inferInsert>
}

function createDatabase() {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  db.insert(players).values([
    { puuid: "p1", riotId: "Me#EUW", region: "eu", isAdmin: true },
    { puuid: "p2", riotId: "Friend#EUW", region: "eu" },
    { puuid: "p3", riotId: "Gone#EUW", region: "eu", status: "removed" },
  ]).run()
  let startedAt = 100
  const addMatch = (spec: MatchSpec) => {
    db.insert(matches).values({ matchId: spec.matchId, mapId: spec.mapId ?? "bind", queueId: "competitive", seasonId: "act", startedAt: startedAt++, roundsPlayed: spec.roundsWon + spec.roundsLost, ...spec.extra }).run()
    db.insert(matchTeams).values({ matchId: spec.matchId, teamId: "Red", roundsWon: spec.roundsWon, roundsLost: spec.roundsLost, won: spec.roundsWon > spec.roundsLost }).run()
    const base = { matchId: spec.matchId, teamId: "Red", score: 0, assists: 0, damageReceived: 0 }
    db.insert(matchPlayers).values({
      ...base, puuid: "p1", riotId: "p1", agentId: spec.agentId, kills: spec.kills, deaths: spec.deaths, damageDealt: spec.damage,
      headshots: spec.headshots, bodyshots: spec.bodyshots, legshots: spec.legshots, partyId: spec.partyWith ? `party-${spec.matchId}` : null,
    }).run()
    if (spec.partyWith) {
      db.insert(matchPlayers).values({ ...base, puuid: spec.partyWith, riotId: spec.partyWith, agentId: "sova", kills: 0, deaths: 0, damageDealt: 0, headshots: 0, bodyshots: 0, legshots: 0, partyId: `party-${spec.matchId}` }).run()
    }
    if (spec.rrChange !== undefined) db.insert(mmrHistory).values({ puuid: "p1", matchId: spec.matchId, rrChange: spec.rrChange, date: 0 }).run()
  }
  return { db, addMatch }
}

function seededDatabase() {
  const { db, addMatch } = createDatabase()
  const stats = { headshots: 0, bodyshots: 0, legshots: 0 }
  addMatch({ matchId: "m1", roundsWon: 13, roundsLost: 5, agentId: "jett", kills: 20, deaths: 10, damage: 3600, headshots: 10, bodyshots: 20, legshots: 10, partyWith: "p2", rrChange: 20 })
  addMatch({ matchId: "m2", roundsWon: 5, roundsLost: 13, agentId: "jett", kills: 10, deaths: 10, damage: 1800, headshots: 5, bodyshots: 10, legshots: 5, partyWith: "p3", rrChange: -10 })
  addMatch({ matchId: "m3", roundsWon: 10, roundsLost: 10, agentId: "sage", kills: 5, deaths: 0, damage: 2000, ...stats }) // draw, no RR
  addMatch({ matchId: "m4", roundsWon: 13, roundsLost: 0, agentId: "sage", kills: 15, deaths: 5, damage: 2600, headshots: 0, bodyshots: 10, legshots: 0, partyWith: "p2", rrChange: 15 })
  // Never counted: other map, Excluded, other Act, other Mode.
  addMatch({ matchId: "x-ascent", mapId: "ascent", roundsWon: 13, roundsLost: 0, agentId: "omen", kills: 99, deaths: 1, damage: 9999, ...stats })
  addMatch({ matchId: "x-custom", roundsWon: 13, roundsLost: 0, agentId: "omen", kills: 99, deaths: 1, damage: 9999, ...stats, extra: { isCustom: true } })
  addMatch({ matchId: "x-old", roundsWon: 13, roundsLost: 0, agentId: "omen", kills: 99, deaths: 1, damage: 9999, ...stats, extra: { seasonId: "old" } })
  addMatch({ matchId: "x-unrated", roundsWon: 13, roundsLost: 0, agentId: "omen", kills: 99, deaths: 1, damage: 9999, ...stats, extra: { queueId: "unrated" } })
  return db
}

describe("getProfileMapDetail", () => {
  it("is empty without Matches on the map", () => {
    const { db } = createDatabase()
    expect(getProfileMapDetail(db, getActiveTrackedPuuids(db), "p1", "competitive", "all", "bind")).toEqual({
      kd: null, adr: null, hsPercent: null, avgRr: null, rrMatches: 0, matches: 0, agents: [],
      squad: { matches: 0, wins: 0, losses: 0 }, solo: { matches: 0, wins: 0, losses: 0 },
    })
  })

  it("matches hand-computed sums, squad split, draw exclusion and agent breakdown", () => {
    const db = seededDatabase()
    const detail = getProfileMapDetail(db, getActiveTrackedPuuids(db), "p1", "competitive", "act", "bind")
    expect(detail.matches).toBe(4)
    expect(detail.kd).toBe(50 / 25) // kills 20+10+5+15, deaths 10+10+0+5
    expect(detail.adr).toBe(10000 / 69) // damage 3600+1800+2000+2600 over Rounds 18+18+20+13
    expect(detail.hsPercent).toBe((15 / 70) * 100) // headshots 10+5+0+0 of shots 40+20+0+10
    // RR: m3 has none, so the average is over 3 of 4 Matches.
    expect(detail.avgRr).toBe((20 - 10 + 15) / 3)
    expect(detail.rrMatches).toBe(3)
    // Squad = a Party with another active Tracked Player (m1, m4); p3 is removed, so m2 is solo, as is the partyless draw m3.
    expect(detail.squad).toEqual({ matches: 2, wins: 2, losses: 0 })
    expect(detail.solo).toEqual({ matches: 2, wins: 0, losses: 1 })
    // Agents tie on 2 Matches: by id; the draw counts as a Match but neither a win nor a loss.
    expect(detail.agents).toEqual([
      { agentId: "jett", matches: 2, wins: 1, losses: 1 },
      { agentId: "sage", matches: 2, wins: 1, losses: 0 },
    ])
  })

  it("filters by map", () => {
    const db = seededDatabase()
    const detail = getProfileMapDetail(db, getActiveTrackedPuuids(db), "p1", "competitive", "act", "ascent")
    expect(detail.matches).toBe(1)
    expect(detail.agents).toEqual([{ agentId: "omen", matches: 1, wins: 1, losses: 0 }])
  })

  it("follows the Mode and Act filter", () => {
    const db = seededDatabase()
    expect(getProfileMapDetail(db, getActiveTrackedPuuids(db), "p1", "competitive", "all", "bind").matches).toBe(5) // adds x-old
    expect(getProfileMapDetail(db, getActiveTrackedPuuids(db), "p1", "competitive", "old", "bind").matches).toBe(1)
    expect(getProfileMapDetail(db, getActiveTrackedPuuids(db), "p1", "unrated", "act", "bind").matches).toBe(1)
    expect(getProfileMapDetail(db, getActiveTrackedPuuids(db), "p1", "unrated", "all", "bind").matches).toBe(1)
  })

  it("has a null avgRr and a null K/D denominator guard when nothing is tracked", () => {
    const { db, addMatch } = createDatabase()
    addMatch({ matchId: "a", roundsWon: 13, roundsLost: 0, agentId: "jett", kills: 7, deaths: 0, damage: 0, headshots: 0, bodyshots: 0, legshots: 0 })
    expect(getProfileMapDetail(db, getActiveTrackedPuuids(db), "p1", "competitive", "all", "bind")).toMatchObject({ kd: 7, adr: 0, hsPercent: null, avgRr: null, rrMatches: 0 })
  })
})

describe("getProfileMatches mapId", () => {
  it("limits to the map, newest first", () => {
    const db = seededDatabase()
    expect(getProfileMatches(db, getActiveTrackedPuuids(db), "p1", "competitive", "act", 2, "bind").map((match) => match.matchId)).toEqual(["m4", "m3"])
    expect(getProfileMatches(db, getActiveTrackedPuuids(db), "p1", "competitive", "act", undefined, "ascent").map((match) => match.matchId)).toEqual(["x-ascent"])
  })
})
