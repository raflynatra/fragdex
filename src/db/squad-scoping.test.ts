import { describe, expect, it } from "vitest"
import { getAwards } from "./awards"
import { migrateDatabase, openDatabase } from "./connection"
import { getDirectory } from "./directory"
import { getMatchDetail } from "./match-detail"
import { getCompareAgentsMaps } from "./compare-agents-maps"
import { getPairStats } from "./compare-pairs"
import { lookupProfile } from "./profile"
import { getProfileTeammates } from "./profile-teammates"
import { getRecords } from "./records"
import { matches, matchPlayers, matchTeams, playerAliases, players, squadPlayers, squads } from "./schema"
import { getProfileStandings } from "./squad-standing"
import { getSquadTrackedPuuids } from "./squads"

// Two Squads sharing one player ("shared"). Everyone plays every Match in one Party, so a leak would show everywhere.
const NOW = Date.parse("2026-11-20T12:00:00Z")
const ALL = ["a1", "a2", "shared", "b1", "b2"]

function seed() {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  for (const puuid of ALL) db.insert(players).values({ puuid, riotId: `${puuid}#EUW`, region: "eu" }).run()
  db.insert(playerAliases).values(ALL.map((puuid) => ({ riotId: `${puuid}#euw`, puuid, lastSeenAt: NOW }))).run()
  db.insert(squads).values([{ id: 1, name: "A", slug: "a", createdAt: NOW }, { id: 2, name: "B", slug: "b", createdAt: NOW }]).run()
  db.insert(squadPlayers).values([
    ...["a1", "a2", "shared"].map((puuid) => ({ squadId: 1, puuid, addedAt: NOW })),
    ...["shared", "b1", "b2"].map((puuid) => ({ squadId: 2, puuid, addedAt: NOW })),
    { squadId: 1, puuid: "b1", status: "removed" as const, removedAt: NOW, addedAt: NOW }, // removed from A: still not in A's set
  ]).run()
  for (let index = 0; index < 12; index++) {
    const matchId = `m${index}`
    db.insert(matches).values({ matchId, queueId: "competitive", seasonId: "act", startedAt: NOW + index, roundsPlayed: 20 }).run()
    db.insert(matchTeams).values([
      { matchId, teamId: "Red", roundsWon: 13, roundsLost: 7, won: true },
      { matchId, teamId: "Blue", roundsWon: 7, roundsLost: 13, won: false },
    ]).run()
    db.insert(matchPlayers).values(ALL.map((puuid) => ({
      matchId, puuid, riotId: puuid, teamId: "Red", partyId: "party", score: 4000 + ALL.indexOf(puuid) * 100, kills: 10 + ALL.indexOf(puuid), deaths: 10,
      assists: 0, headshots: 0, bodyshots: 0, legshots: 0, damageDealt: 2000, damageReceived: 0,
    }))).run()
  }
  return db
}
const puuidsOf = (rows: { puuid: string }[]) => rows.map((row) => row.puuid)

describe.each([
  { squadId: 1, own: ["a1", "a2", "shared"], other: ["b1", "b2"] },
  { squadId: 2, own: ["b1", "b2", "shared"], other: ["a1", "a2"] },
])("Squad $squadId's pages never include the other Squad's players", ({ squadId, own, other }) => {
  const db = seed()
  const tracked = getSquadTrackedPuuids(db, squadId)
  const viewer = own[0]

  it("feeds the stats queries exactly its own active players", () => {
    expect([...tracked].sort()).toEqual([...own].sort())
  })

  it("Standings and Awards", () => {
    expect(getProfileStandings(db, tracked, NOW, viewer, "competitive", "act")?.acs?.rankedCount).toBe(3)
    expect(getProfileStandings(db, tracked, NOW, other[0], "competitive", "act")).toBeNull()
    const { awards, rankedCount, unranked } = getAwards(db, tracked, NOW, "competitive", "act")
    expect(rankedCount).toBe(3)
    const named = [...unranked, ...awards.flatMap((award) => [...award.holders, ...award.chasing, ...award.third])]
    expect(named.map((player) => player.puuid).filter((puuid) => other.includes(puuid))).toEqual([])
  })

  it("Records", () => {
    const records = Object.values(getRecords(db, tracked))
    expect(records.some((record) => record !== null && other.includes(record.puuid))).toBe(false)
  })

  it("Directory and Compare", () => {
    expect(puuidsOf(getDirectory(db, tracked, NOW)).sort()).toEqual([...own].sort())
    expect(lookupProfile(db, tracked, `${other[0]}-euw`)).toEqual({ kind: "not-found" })
    const compared = getPairStats(db, tracked, "competitive", "act")
    expect(JSON.stringify(compared)).not.toMatch(new RegExp(other.join("|")))
    expect(puuidsOf(getCompareAgentsMaps(db, tracked, "competitive", "act")).filter((puuid) => other.includes(puuid))).toEqual([])
  })

  it("Played Together and Stacks", () => {
    const { teammates, stacks } = getProfileTeammates(db, tracked, viewer, "competitive", "act")
    expect(puuidsOf(teammates).sort()).toEqual(own.filter((puuid) => puuid !== viewer).sort())
    expect(stacks.flatMap((stack) => puuidsOf(stack.members)).filter((puuid) => other.includes(puuid))).toEqual([])
  })

  it("a Match shows everyone but marks only this Squad's players as tracked", () => {
    const players = getMatchDetail(db, tracked, "m0")!.teams.flatMap((team) => team.players)
    expect(players).toHaveLength(ALL.length)
    expect(players.filter((player) => player.isTracked).map((player) => player.puuid).sort()).toEqual([...own].sort())
  })
})
