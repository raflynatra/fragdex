import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { matches, matchPlayers, matchTeams } from "@/db/schema"
import { matchesSchema } from "@/lib/henrikdev/schemas"
import { eq } from "drizzle-orm"
import { countedMatches } from "@/db/match-filter"
import { getPlayedModes } from "@/db/modes"
import { backfillCustomFlag, normalizeMatch } from "./normalize"
import { readRawMatch, storeRawMatch } from "./raw-store"

const fixturePath = path.resolve(__dirname, "../../../tests/fixtures/henrikdev/matches-v4.json")

const playerRef = (index: number, team: string) => ({ puuid: `p${index}`, name: `N${index}`, tag: "T", team })

function buildMatch(matchId: string, { teamCount = 2, rounds = ["Elimination", "Elimination"] } = {}) {
  const teamIds = ["Red", "Blue", "Green", "Yellow"].slice(0, teamCount)
  return {
    metadata: {
      match_id: matchId, queue: { id: "competitive", name: "Competitive", mode_type: "Standard" },
      season: { id: "s1", short: "e1a1" }, map: { id: "m1", name: "Ascent" },
      started_at: "2026-11-25T15:36:55.304Z", game_length_in_ms: 1000, is_completed: true,
      mvp: playerRef(0, "Red"), region: "eu", platform: "PC", game_version: "v1",
    },
    teams: teamIds.map((teamId) => ({
      team_id: teamId, rounds: { won: 1, lost: 1 }, won: teamId === "Red", mvp: null, placement: null,
    })),
    players: Array.from({ length: 10 }, (_, index) => ({
      puuid: `p${index}`, name: `N${index}`, tag: "T", team_id: teamIds[index % teamCount], party_id: null,
      agent: { id: "a1", name: "Jett" }, tier: { id: 12, name: "Gold 1" },
      stats: { score: 100, kills: 5, deaths: 4, assists: 3, headshots: 1, bodyshots: 2, legshots: 3, damage: { dealt: 700, received: 600 } },
      behavior: { afk_rounds: 0 },
    })),
    rounds: rounds.map((result, index) => ({
      id: index, result, winning_team: "Red", winning_team_role: null, ceremony: null, ceremony_player: null,
      ceremony_team: null, first_blood: null, plant: null, defuse: null, stats: [],
    })),
    kills: [],
  }
}

function setup() {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  return db
}

const snapshot = (db: ReturnType<typeof setup>) =>
  JSON.stringify([
    db.select().from(matches).all(),
    db.select().from(matchTeams).all(),
    db.select().from(matchPlayers).all(),
  ])

describe("normalizeMatch", () => {
  it("round-trips the raw Match through gzip", () => {
    const db = setup()
    const rawMatch = buildMatch("m1")
    storeRawMatch(db, "m1", rawMatch)
    expect(readRawMatch(db, "m1")).toEqual(rawMatch)
  })

  it("derives the Match, 2 Teams and all 10 players", () => {
    const db = setup()
    storeRawMatch(db, "m1", buildMatch("m1"))
    expect(normalizeMatch(db, "m1")).toEqual({ derived: true })
    expect(db.select().from(matches).all()).toHaveLength(1)
    expect(db.select().from(matchTeams).all()).toHaveLength(2)
    expect(db.select().from(matchPlayers).all()).toHaveLength(10)
  })

  it("normalizes and stores a Match with a null queue name (custom game)", () => {
    const db = setup()
    const rawMatch = buildMatch("m1")
    rawMatch.metadata.queue.name = null as unknown as string
    storeRawMatch(db, "m1", rawMatch)
    expect(normalizeMatch(db, "m1")).toEqual({ derived: true })
    expect(db.select().from(matches).all()).toHaveLength(1)
  })

  it("flags a custom game Excluded, not a competitive one, and stats and the Mode selector ignore it", () => {
    const db = setup()
    const customMatch = buildMatch("custom1")
    customMatch.metadata.queue = { id: "custom", name: "Custom Game", mode_type: "Skirmish" }
    storeRawMatch(db, "custom1", customMatch)
    storeRawMatch(db, "comp1", buildMatch("comp1"))
    normalizeMatch(db, "custom1")
    normalizeMatch(db, "comp1")
    const flagOf = (matchId: string) => db.select().from(matches).where(eq(matches.matchId, matchId)).get()!.isCustom
    expect(flagOf("custom1")).toBe(true)
    expect(flagOf("comp1")).toBe(false)
    expect(getPlayedModes(db).map((mode) => mode.value)).toEqual(["competitive"])
    expect(db.select({ matchId: matches.matchId }).from(matches).where(countedMatches("custom")).all()).toEqual([])
  })

  it("backfillCustomFlag flags already-stored custom Matches once", () => {
    const db = setup()
    const customMatch = buildMatch("custom1")
    customMatch.metadata.queue = { id: "custom", name: "Custom Game", mode_type: "Skirmish" }
    storeRawMatch(db, "custom1", customMatch)
    normalizeMatch(db, "custom1")
    db.update(matches).set({ isCustom: false }).run()
    expect(backfillCustomFlag(db)).toBe(1)
    expect(backfillCustomFlag(db)).toBe(0)
    expect(db.select().from(matches).get()!.isCustom).toBe(true)
  })

  it("does not count padded Surrendered rounds as played", () => {
    const db = setup()
    storeRawMatch(db, "m1", buildMatch("m1", { rounds: ["Elimination", "Defuse", "Surrendered", "Surrendered"] }))
    normalizeMatch(db, "m1")
    expect(db.select().from(matches).get()).toMatchObject({ roundsPlayed: 2, endedBySurrender: true })
  })

  it("keeps non-2-Team Matches raw only", () => {
    const db = setup()
    storeRawMatch(db, "m1", buildMatch("m1", { teamCount: 4 }))
    expect(normalizeMatch(db, "m1")).toEqual({ derived: false })
    expect(db.select().from(matches).all()).toHaveLength(0)
    expect(readRawMatch(db, "m1")).toBeTruthy()
  })

  it("yields identical rows when re-run", () => {
    const db = setup()
    storeRawMatch(db, "m1", buildMatch("m1"))
    normalizeMatch(db, "m1")
    const firstRun = snapshot(db)
    normalizeMatch(db, "m1")
    expect(snapshot(db)).toBe(firstRun)
  })

  it.skipIf(!existsSync(fixturePath))("normalizes the recorded fixture (1-6 surrender = 7 rounds, not 14)", () => {
    const db = setup()
    const fixtureMatches = matchesSchema.parse(JSON.parse(readFileSync(fixturePath, "utf8"))).data
    for (const match of fixtureMatches) storeRawMatch(db, match.metadata.match_id, match)
    const results = fixtureMatches.map((match) => normalizeMatch(db, match.metadata.match_id))
    expect(results.filter((result) => !result.derived)).toHaveLength(2) // the two 8-Team Matches
    const surrenderedMatch = db.select().from(matches).all().find((row) => row.roundsPlayed === 7)
    expect(surrenderedMatch?.endedBySurrender).toBe(true)
  })
})
