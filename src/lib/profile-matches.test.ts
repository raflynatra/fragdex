import { afterEach, describe, expect, it } from "vitest"
import type { ProfileMatch } from "@/db/profile-matches"
import { filterMatches, groupMatchesByDay } from "./profile-matches"

const originalTimeZone = process.env.TZ
afterEach(() => {
  if (originalTimeZone === undefined) delete process.env.TZ
  else process.env.TZ = originalTimeZone
})

const match = (matchId: string, startedAt: string, result: ProfileMatch["result"], acs: number | null, rrChange: number | null): ProfileMatch =>
  ({ matchId, mapId: null, agentId: null, startedAt: Date.parse(startedAt), result, roundsWon: 0, roundsLost: 0, acs, rrChange, kills: 0, deaths: 0, assists: 0, adr: null, hsPercent: null, isMvp: false, partyTeammates: [] })

describe("groupMatchesByDay", () => {
  const matches = [
    match("c", "2026-03-02T20:00:00Z", "W", 300, 20),
    match("b", "2026-03-02T10:00:00Z", "L", 200, -10),
    match("a", "2026-03-02T09:00:00Z", "D", 100, null),
  ]

  it("sums W-L, averages ACS and nets tracked RR per day", () => {
    process.env.TZ = "UTC"
    const [day] = groupMatchesByDay(matches)
    expect(groupMatchesByDay(matches)).toHaveLength(1)
    expect(day).toMatchObject({ wins: 1, losses: 1, avgAcs: 200, netRr: 10 })
  })

  it("splits across a time-zone boundary: 20:00Z is the next local day in UTC+7", () => {
    process.env.TZ = "Asia/Jakarta"
    const days = groupMatchesByDay(matches)
    expect(days.map((day) => day.matches.map((dayMatch) => dayMatch.matchId))).toEqual([["c"], ["b", "a"]])
  })

  it("leaves RR and ACS null when nothing is known", () => {
    process.env.TZ = "UTC"
    expect(groupMatchesByDay([match("x", "2026-03-02T09:00:00Z", "W", null, null)])[0]).toMatchObject({ avgAcs: null, netRr: null })
  })
})

describe("filterMatches", () => {
  const pool = [
    { ...match("a", "2026-03-02T09:00:00Z", "W", 1, null), mapId: "m1", agentId: "x" },
    { ...match("b", "2026-03-02T10:00:00Z", "L", 1, null), mapId: "m2", agentId: "x" },
    { ...match("c", "2026-03-02T11:00:00Z", "W", 1, null), mapId: "m2", agentId: "y" },
  ]
  it("keeps everything with no filter and ANDs the filters", () => {
    expect(filterMatches(pool, {})).toHaveLength(3)
    expect(filterMatches(pool, { result: "W", mapId: "m2" }).map((row) => row.matchId)).toEqual(["c"])
    expect(filterMatches(pool, { agentId: "x" }).map((row) => row.matchId)).toEqual(["a", "b"])
  })
})
