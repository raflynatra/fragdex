import { getActiveTrackedPuuids } from "./tracked-players"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"
import { MatchScoreboard } from "@/app/s/[squadSlug]/m/[matchId]/scoreboard"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { matches, mmrHistory, players } from "@/db/schema"
import { normalizeMatch } from "@/worker/normalize/normalize"
import { storeRawMatch } from "@/worker/normalize/raw-store"
import { buildMatch } from "@/worker/normalize/test-match"
import { getMatchDetail } from "./match-detail"

function setup() {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  return db
}

const playerRef = (index: number) => ({ puuid: `p${index}`, name: `N${index}`, tag: "T", team: index % 2 ? "Blue" : "Red" })

function trackPlayers(db: ReturnType<typeof setup>, indexes: number[]) {
  db.insert(players).values(indexes.map((index) => ({ puuid: `p${index}`, riotId: `N${index}#T`, region: "eu" }))).run()
}

describe("getMatchDetail", () => {
  it("is null for an unknown Match", () => {
    const db = setup()
    expect(getMatchDetail(db, getActiveTrackedPuuids(db), "nope")).toBeNull()
  })

  it("is null for a non-2-Team Match (raw only)", () => {
    const db = setup()
    const rawMatch = buildMatch("m1")
    rawMatch.teams.push(...rawMatch.teams.map((team) => ({ ...team, team_id: `${team.team_id}2` })))
    storeRawMatch(db, "m1", rawMatch)
    normalizeMatch(db, "m1")
    expect(getMatchDetail(db, getActiveTrackedPuuids(db), "m1")).toBeNull()
  })

  it("marks Match MVP and Team MVP from the API, with 5 players per Team", () => {
    const db = setup()
    const rawMatch = buildMatch("m1")
    rawMatch.metadata.mvp = playerRef(0) as never
    rawMatch.teams[0].mvp = playerRef(0) as never
    rawMatch.teams[1].mvp = playerRef(3) as never
    storeRawMatch(db, "m1", rawMatch)
    normalizeMatch(db, "m1")

    const detail = getMatchDetail(db, getActiveTrackedPuuids(db), "m1")!
    const allPlayers = detail.teams.flatMap((team) => team.players)
    expect(detail.teams.map((team) => team.players.length)).toEqual([5, 5])
    expect(allPlayers.filter((player) => player.isMatchMvp).map((player) => player.puuid)).toEqual(["p0"])
    expect(allPlayers.filter((player) => player.isTeamMvp).map((player) => player.puuid).sort()).toEqual(["p0", "p3"])
  })

  it("derives First Blood and First Death and puts the squad's Team first", () => {
    const db = setup()
    storeRawMatch(db, "m1", buildMatch("m1"))
    normalizeMatch(db, "m1")
    trackPlayers(db, [1, 3]) // both Blue
    const detail = getMatchDetail(db, getActiveTrackedPuuids(db), "m1")!
    expect(detail.teams[0].teamId).toBe("Blue")
    const blueByPuuid = new Map(detail.teams[0].players.map((player) => [player.puuid, player]))
    expect(blueByPuuid.get("p1")).toMatchObject({ firstBloods: 2, firstDeaths: 1, multiKills: 0, killRounds: 0 })
    expect(blueByPuuid.get("p3")).toMatchObject({ firstDeaths: 1, killRounds: 0 })
  })

  it("counts a Round once in killRounds however many kills the player gets in it", () => {
    const db = setup()
    const rawMatch = buildMatch("m1")
    const extraKill = (round: number, timeInRound: number, victimIndex: number) => ({
      ...rawMatch.kills[0], round, time_in_round_in_ms: timeInRound, victim: playerRef(victimIndex), assistants: [],
    })
    // p0 already has 1 kill in Round 0; add 2 more there (a 3-kill Round) and 1 in Round 1
    rawMatch.kills.push(extraKill(0, 6000, 3), extraKill(0, 7000, 5), extraKill(1, 9000, 7))
    storeRawMatch(db, "m1", rawMatch)
    normalizeMatch(db, "m1")

    const playerByPuuid = new Map(getMatchDetail(db, getActiveTrackedPuuids(db), "m1")!.teams.flatMap((team) => team.players).map((player) => [player.puuid, player]))
    expect(playerByPuuid.get("p0")).toMatchObject({ killRounds: 2, multiKills: 1 })
    expect(playerByPuuid.get("p2")).toMatchObject({ killRounds: 1, multiKills: 0 })
    expect(playerByPuuid.get("p1")).toMatchObject({ killRounds: 0 })
  })

  it("flags only active Tracked Players, RR where known, and strangers render unlinked", () => {
    const db = setup()
    storeRawMatch(db, "m1", buildMatch("m1"))
    normalizeMatch(db, "m1")
    trackPlayers(db, [0, 2])
    db.insert(players).values({ puuid: "p4", riotId: "N4#T", region: "eu", status: "removed" }).run()
    db.insert(mmrHistory).values({ puuid: "p0", matchId: "m1", rrChange: 21, date: 1 }).run()

    const detail = getMatchDetail(db, getActiveTrackedPuuids(db), "m1")!
    expect(detail.squad.map((player) => player.puuid).sort()).toEqual(["p0", "p2"])
    expect(Object.fromEntries(detail.squad.map((player) => [player.puuid, player.rrChange]))).toEqual({ p0: 21, p2: null })

    const html = renderToStaticMarkup(createElement(MatchScoreboard, { squadSlug: "squad", match: detail, tiers: new Map(), agents: new Map() }))
    expect(html).toContain('href="/s/squad/p/N0-T"')
    expect(html).not.toContain('href="/s/squad/p/N1-T"') // stranger
    expect(html).not.toContain('href="/s/squad/p/N4-T"') // removed player
    expect(html).toContain("+21 RR")
  })

  it("shows a surrender Match with 7 Rounds, not the padded 14, and flags Excluded Matches", () => {
    const db = setup()
    storeRawMatch(db, "m1", buildMatch("m1", { realRounds: 7, paddedRounds: 7 }))
    normalizeMatch(db, "m1")
    expect(getMatchDetail(db, getActiveTrackedPuuids(db), "m1")).toMatchObject({ roundsPlayed: 7, isExcluded: false })

    db.update(matches).set({ isCustom: true }).where(eq(matches.matchId, "m1")).run()
    expect(getMatchDetail(db, getActiveTrackedPuuids(db), "m1")?.isExcluded).toBe(true)
  })
})
