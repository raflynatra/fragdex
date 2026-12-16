import { getActiveTrackedPuuids } from "./tracked-players"
import { describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "./connection"
import { getActSeasonIds } from "./match-filter"
import { matches, matchPlayers, players } from "./schema"
import { getTrackedPlayerCards } from "./stats"

function createDatabase() {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  db.insert(players).values({ puuid: "p1", riotId: "One#EUW", region: "eu", isAdmin: true }).run()
  db.insert(players).values({ puuid: "p2", riotId: "Two#EUW", region: "eu" }).run()
  return db
}

type MatchOverrides = Partial<typeof matches.$inferInsert>

/** Inserts a Match where p1 has 1000 score, 10 kills, 5 deaths over 10 rounds. */
function addMatch(db: ReturnType<typeof createDatabase>, matchId: string, overrides: MatchOverrides = {}) {
  db.insert(matches)
    .values({ matchId, queueId: "competitive", seasonId: "act-new", startedAt: 1000, roundsPlayed: 10, ...overrides })
    .run()
  db.insert(matchPlayers)
    .values({
      matchId, puuid: "p1", riotId: "One#EUW", teamId: "Red", score: 1000, kills: 10, deaths: 5, assists: 0,
      headshots: 0, bodyshots: 0, legshots: 0, damageDealt: 0, damageReceived: 0,
    })
    .run()
}

function cardFor(db: ReturnType<typeof createDatabase>, seasonId: string | "all" | null) {
  return getTrackedPlayerCards(db, getActiveTrackedPuuids(db), "competitive", seasonId).find((card) => card.puuid === "p1")!
}

describe("Act filter", () => {
  it("counts Remakes, custom games and out-of-Act Matches in no stat", () => {
    const db = createDatabase()
    addMatch(db, "counted")
    addMatch(db, "remake", { isRemake: true })
    addMatch(db, "custom", { isCustom: true })
    addMatch(db, "other-act", { seasonId: "act-old" })
    addMatch(db, "other-queue", { queueId: "unrated" })

    expect(cardFor(db, "act-new")).toMatchObject({ acs: 100, kd: 2, matchCount: 1 })
    expect(cardFor(db, "all")).toMatchObject({ acs: 100, kd: 2, matchCount: 2 })
  })

  it("defaults to the newest season with a counted Match", () => {
    const db = createDatabase()
    addMatch(db, "old", { seasonId: "act-old", startedAt: 1 })
    addMatch(db, "new", { seasonId: "act-new", startedAt: 2 })
    addMatch(db, "newer-remake", { seasonId: "act-newest", startedAt: 3, isRemake: true })
    expect(getActSeasonIds(db)).toEqual(["act-new", "act-old"])
  })

  it("gives empty stats for a player with no Matches in the Act", () => {
    const db = createDatabase()
    addMatch(db, "counted")
    const secondPlayerCard = getTrackedPlayerCards(db, getActiveTrackedPuuids(db), "competitive", "act-new").find((card) => card.puuid === "p2")!
    expect(secondPlayerCard).toMatchObject({ acs: null, kd: null, matchCount: 0 })
    expect(cardFor(db, "act-missing")).toMatchObject({ acs: null, kd: null, matchCount: 0 })
  })

  it("does not crash with no Matches at all", () => {
    const db = createDatabase()
    expect(getActSeasonIds(db)).toEqual([])
    expect(cardFor(db, null)).toMatchObject({ acs: null, kd: null, matchCount: 0 })
    expect(cardFor(db, "all")).toMatchObject({ acs: null, kd: null, matchCount: 0 })
  })
})
