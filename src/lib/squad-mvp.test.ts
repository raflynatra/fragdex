import { describe, expect, it } from "vitest"
import type { Award, Awards } from "@/db/awards"
import { computeSquadMvp, squadMvpPlaces, formatPoints } from "./squad-mvp"

const player = (name: string) => ({ puuid: name, riotId: name, agentId: null })
const award = (key: Award["key"], holders: string[], chasing: string[] = [], third: string[] = []): Award => ({
  key, holders: holders.map(player), value: 1, chasing: chasing.map(player), chasingValue: 0, third: third.map(player),
})
const wrap = (awards: Award[]): Awards => ({ awards, rankedCount: 3, unranked: [] })

describe("computeSquadMvp", () => {
  it("scores 3/2/1 per placement and lists Awards held", () => {
    const standings = computeSquadMvp(wrap([award("topFragger", ["A"], ["B"], ["C"]), award("winner", ["A"], ["C"], ["B"])]))
    expect(standings.map((standing) => [standing.riotId, standing.points])).toEqual([["A", 6], ["B", 3], ["C", 3]])
    expect(standings[0].awardsHeld).toEqual(["topFragger", "winner"])
  })
  it("tied players each get the full placement points", () => {
    const standings = computeSquadMvp(wrap([award("topFragger", ["A", "B"], ["C"])]))
    expect(standings.map((standing) => standing.points)).toEqual([3, 3, 2])
  })
  it("places group ties: tied top share #1, next distinct points is #2", () => {
    const places = squadMvpPlaces(computeSquadMvp(wrap([award("topFragger", ["A", "B"], ["C"])])))
    expect(places.map((place) => place.map((standing) => standing.riotId))).toEqual([["A", "B"], ["C"]])
  })
  it("is empty without Awards", () => {
    expect(squadMvpPlaces(computeSquadMvp(wrap([])))).toEqual([])
  })
})

describe("formatPoints", () => {
  it("is singular only for 1", () => {
    expect([0, 1, 2, 17].map(formatPoints)).toEqual(["0 pts", "1 pt", "2 pts", "17 pts"])
  })
})
