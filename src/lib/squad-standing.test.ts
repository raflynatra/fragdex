import { describe, expect, it } from "vitest"
import { squadStanding } from "./squad-standing"

const candidates = [
  { puuid: "a", value: 250 }, { puuid: "b", value: 250 }, { puuid: "c", value: 200 }, { puuid: "d", value: null },
]

describe("squadStanding", () => {
  it("ties share the best position and the next value skips ahead", () => {
    expect(squadStanding("a", candidates)).toEqual({ position: 1, rankedCount: 3, isBest: true })
    expect(squadStanding("b", candidates)).toEqual({ position: 1, rankedCount: 3, isBest: true })
    expect(squadStanding("c", candidates)).toEqual({ position: 3, rankedCount: 3, isBest: false })
  })
  it("is null for a player without a value or not competing", () => {
    expect(squadStanding("d", candidates)).toBeNull()
    expect(squadStanding("zz", candidates)).toBeNull()
  })
})
