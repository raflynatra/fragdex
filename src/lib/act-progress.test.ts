import { describe, expect, it } from "vitest"
import { deriveActProgress } from "./act-progress"

describe("deriveActProgress", () => {
  it("is empty without any tracked RR", () => {
    expect(deriveActProgress([{ matchId: "a", elo: null, rrChange: null }])).toEqual([])
  })

  it("puts untracked Matches on the tier floor, dashed, joined to the exact line", () => {
    const points = deriveActProgress([
      { matchId: "a", elo: null, rrChange: null },
      { matchId: "b", elo: null, rrChange: null },
      { matchId: "c", elo: 1050, rrChange: 20 },
      { matchId: "d", elo: 1070, rrChange: 20 },
    ])
    expect(points.map((point) => point.elo)).toEqual([1000, 1000, 1050, 1070])
    expect(points.map((point) => point.exact)).toEqual([null, null, 1050, 1070])
    expect(points.map((point) => point.estimated)).toEqual([1000, 1000, 1050, null])
  })

  it("carries the previous value over a later gap", () => {
    const points = deriveActProgress([
      { matchId: "a", elo: 1050, rrChange: 10 },
      { matchId: "b", elo: null, rrChange: null },
      { matchId: "c", elo: 1080, rrChange: 30 },
    ])
    expect(points.map((point) => point.elo)).toEqual([1050, 1050, 1080])
    expect(points.map((point) => point.estimated)).toEqual([1050, 1050, 1080])
  })
})
