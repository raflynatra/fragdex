import { getActiveTrackedPuuids } from "./tracked-players"
import { describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "./connection"
import { getProfileTeammates } from "./profile-teammates"
import { matches, matchPlayers, matchTeams, players } from "./schema"

type Seat = [puuid: string, teamId: string, partyId: string | null]

function createDatabase() {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  for (const puuid of ["a", "b", "c", "d"]) db.insert(players).values({ puuid, riotId: `${puuid.toUpperCase()}#EUW`, region: "eu" }).run()
  db.insert(players).values({ puuid: "gone", riotId: "Gone#EUW", region: "eu", status: "removed" }).run()
  const addMatch = (matchId: string, redWon: number, blueWon: number, seats: Seat[], extra: Partial<typeof matches.$inferInsert> = {}) => {
    db.insert(matches).values({ matchId, queueId: "competitive", seasonId: "act", startedAt: 100, roundsPlayed: redWon + blueWon, ...extra }).run()
    db.insert(matchTeams).values([
      { matchId, teamId: "Red", roundsWon: redWon, roundsLost: blueWon, won: redWon > blueWon },
      { matchId, teamId: "Blue", roundsWon: blueWon, roundsLost: redWon, won: blueWon > redWon },
    ]).run()
    db.insert(matchPlayers).values(seats.map(([puuid, teamId, partyId]) => ({
      matchId, puuid, riotId: puuid, teamId, partyId, score: 0, kills: 0, deaths: 0, assists: 0, headshots: 0, bodyshots: 0, legshots: 0, damageDealt: 0, damageReceived: 0,
    }))).run()
  }
  return { db, addMatch }
}

describe("getProfileTeammates", () => {
  it("is empty without Matches", () => {
    const { db } = createDatabase()
    expect(getProfileTeammates(db, getActiveTrackedPuuids(db), "a", "competitive", "all")).toEqual({ teammates: [], stacks: [] })
  })

  it("counts Played Together by Party, not Team; a trio Match feeds each pair but only the trio's Stack", () => {
    const { db, addMatch } = createDatabase()
    addMatch("trio", 13, 5, [["a", "Red", "p1"], ["b", "Red", "p1"], ["c", "Red", "p1"]])
    addMatch("duo", 5, 13, [["a", "Red", "p1"], ["b", "Red", "p1"], ["c", "Red", "p2"]])
    addMatch("same-team-only", 13, 0, [["a", "Red", "p1"], ["b", "Red", "p2"], ["c", "Red", "p3"]])
    const { teammates, stacks } = getProfileTeammates(db, getActiveTrackedPuuids(db), "a", "competitive", "all")
    const row = (puuid: string) => teammates.find((teammate) => teammate.puuid === puuid)
    expect(row("b")).toMatchObject({ matchesTogether: 2, together: { wins: 1, losses: 1 } })
    expect(row("c")).toMatchObject({ matchesTogether: 1, together: { wins: 1, losses: 0 } })
    expect(stacks.map((stack) => [stack.members.map((member) => member.puuid), stack.matches, stack.record])).toEqual([
      [["b"], 1, { wins: 0, losses: 1 }],
      [["b", "c"], 1, { wins: 1, losses: 0 }],
    ])
    // Same-Team-only Match adds no Played Together and no Head-to-Head.
    expect(row("b")!.headToHead).toEqual({ wins: 0, losses: 0 })
  })

  it("counts Head-to-Head on opposing Teams from this player's side; draws, Excluded Matches, removed players and null parties are ignored", () => {
    const { db, addMatch } = createDatabase()
    addMatch("win", 13, 7, [["a", "Red", null], ["d", "Blue", null]])
    addMatch("loss", 3, 13, [["a", "Red", null], ["d", "Blue", null]])
    addMatch("draw", 10, 10, [["a", "Red", null], ["d", "Blue", null]])
    addMatch("custom", 13, 0, [["a", "Red", null], ["d", "Blue", null]], { isCustom: true })
    addMatch("removed", 13, 0, [["a", "Red", "p1"], ["gone", "Red", "p1"]])
    addMatch("null-party", 13, 0, [["a", "Red", null], ["b", "Red", null]])
    const { teammates, stacks } = getProfileTeammates(db, getActiveTrackedPuuids(db), "a", "competitive", "all")
    expect(teammates).toEqual([{ puuid: "d", riotId: "D#EUW", matchesTogether: 0, together: { wins: 0, losses: 0 }, headToHead: { wins: 1, losses: 1 } }])
    expect(stacks).toEqual([])
  })
})
