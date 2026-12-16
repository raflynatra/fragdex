import { describe, expect, it } from "vitest"
import { getAwards } from "./awards"
import { migrateDatabase, openDatabase } from "./connection"
import { getDirectory } from "./directory"
import { getMatchDetail } from "./match-detail"
import { lookupProfile, getProfileHeroData } from "./profile"
import { getProfileMatches } from "./profile-matches"
import { getProfileTeammates } from "./profile-teammates"
import { getRecentMatches } from "./recent-matches"
import { getRecords } from "./records"
import { matches, matchPlayers, matchTeams, playerAliases, players } from "./schema"
import { getProfileStandings } from "./squad-standing"
import { getTrackedPlayerCards } from "./stats"

// Every stats query takes the Tracked Player set from its caller: a player left out of it appears nowhere in the result,
// even if they are `active` in the players table and are the best in every stat.
const NOW = Date.parse("2026-11-20T12:00:00Z")
const WITHOUT_STAR = ["a", "b", "c"]
const WITH_STAR = ["a", "b", "c", "star"]

/** a, b, c and star share one Party on one Team in 12 Matches; star out-scores everyone. */
function seed() {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  for (const puuid of WITH_STAR) db.insert(players).values({ puuid, riotId: `${puuid}#EUW`, region: "eu" }).run()
  db.insert(playerAliases).values(WITH_STAR.map((puuid) => ({ riotId: `${puuid}#euw`, puuid, lastSeenAt: NOW }))).run()
  for (let index = 0; index < 12; index++) {
    const matchId = `m${index}`
    db.insert(matches).values({ matchId, queueId: "competitive", seasonId: "act", startedAt: NOW + index, roundsPlayed: 20 }).run()
    db.insert(matchTeams).values([
      { matchId, teamId: "Red", roundsWon: 13, roundsLost: 7, won: true },
      { matchId, teamId: "Blue", roundsWon: 7, roundsLost: 13, won: false },
    ]).run()
    db.insert(matchPlayers).values(WITH_STAR.map((puuid) => ({
      matchId, puuid, riotId: puuid, teamId: "Red", partyId: "party", score: puuid === "star" ? 9000 : 4000, kills: puuid === "star" ? 40 : 10, deaths: 10,
      assists: 0, headshots: 0, bodyshots: 0, legshots: 0, damageDealt: puuid === "star" ? 6000 : 2000, damageReceived: 0,
    }))).run()
  }
  return db
}
const puuidsOf = (rows: { puuid: string }[]) => rows.map((row) => row.puuid)

describe("the Tracked Player set is a parameter", () => {
  const db = seed()

  it("sanity: with the star in the set, the star shows up", () => {
    expect(puuidsOf(getTrackedPlayerCards(db, WITH_STAR))).toContain("star")
    expect(getRecords(db, WITH_STAR).mostKills?.puuid).toBe("star")
  })

  it("Directory and Compare entries leave the player out", () => {
    expect(puuidsOf(getTrackedPlayerCards(db, WITHOUT_STAR)).sort()).toEqual(WITHOUT_STAR)
    expect(puuidsOf(getDirectory(db, WITHOUT_STAR, NOW)).sort()).toEqual(WITHOUT_STAR)
    expect(getDirectory(db, [], NOW)).toEqual([])
  })

  it("Awards give them no Award, no chase and no unranked entry", () => {
    const { awards, rankedCount, unranked } = getAwards(db, WITHOUT_STAR, NOW, "competitive", "act")
    expect(rankedCount).toBe(3)
    expect(unranked).toEqual([])
    for (const award of awards) expect([...award.holders, ...award.chasing, ...award.third].map((player) => player.puuid)).not.toContain("star")
  })

  it("Squad Standing gives them none and does not count them among the ranked", () => {
    expect(getProfileStandings(db, WITHOUT_STAR, NOW, "star", "competitive", "act")).toBeNull()
    expect(getProfileStandings(db, WITHOUT_STAR, NOW, "a", "competitive", "act")?.acs?.rankedCount).toBe(3)
  })

  it("Records give them no Record", () => {
    const records = Object.values(getRecords(db, WITHOUT_STAR))
    expect(records.every((record) => record === null || record.puuid !== "star")).toBe(true)
    expect(Object.values(getRecords(db, [])).every((record) => record === null)).toBe(true)
  })

  it("Played Together and Stacks leave them out", () => {
    const { teammates, stacks } = getProfileTeammates(db, WITHOUT_STAR, "a", "competitive", "act")
    expect(puuidsOf(teammates).sort()).toEqual(["b", "c"])
    expect(stacks.flatMap((stack) => puuidsOf(stack.members))).not.toContain("star")
    expect(getProfileHeroData(db, WITHOUT_STAR, "a", "competitive", "act").tabCounts.teammates).toBe(2)
    expect(getProfileMatches(db, WITHOUT_STAR, "a", "competitive", "act")[0].partyTeammates.map((mate) => mate.puuid).sort()).toEqual(["b", "c"])
  })

  it("recent Matches leave them out of the squad", () => {
    expect(getRecentMatches(db, WITHOUT_STAR, "competitive", "act")[0].squad.map((member) => member.puuid).sort()).toEqual(WITHOUT_STAR)
    expect(getRecentMatches(db, [], "competitive", "act")).toEqual([])
  })

  it("profile lookup does not find them", () => {
    expect(lookupProfile(db, WITH_STAR, "star-euw")).toMatchObject({ kind: "found", puuid: "star" })
    expect(lookupProfile(db, WITHOUT_STAR, "star-euw")).toEqual({ kind: "not-found" })
  })

  it("a Match still lists everyone, with only the set marked as tracked", () => {
    const detail = getMatchDetail(db, WITHOUT_STAR, "m0")!
    const star = detail.teams.flatMap((team) => team.players).find((player) => player.puuid === "star")
    expect(star).toBeDefined()
    expect(star!.isTracked).toBe(false)
  })
})
