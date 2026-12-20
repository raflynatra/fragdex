import { describe, expect, it } from "vitest"
import { bestIndexes, compareHref, leadIndexes, limitPlayers, parsePlayersParam } from "./compare"

describe("bestIndexes", () => {
  it("highest wins, ties highlight all", () => {
    expect(bestIndexes([10, 30, 20])).toEqual([1])
    expect(bestIndexes([30, 10, 30])).toEqual([0, 2])
  })
  it("lower is better picks the minimum, zero included, ties all", () => {
    expect(bestIndexes([4, 0, 7], true)).toEqual([1])
    expect(bestIndexes([2, 5, 2], true)).toEqual([0, 2])
  })
  it("null never wins; all null has no winner", () => {
    expect(bestIndexes([null, 12, 3], false)).toEqual([1])
    expect(bestIndexes([null, 12, 3], true)).toEqual([2])
    expect(bestIndexes([null, null])).toEqual([])
  })
})

describe("players param", () => {
  it("splits on commas, trims and skips empties", () => {
    expect(parsePlayersParam("a-1, b-2,,c-3")).toEqual(["a-1", "b-2", "c-3"])
    expect(parsePlayersParam(undefined)).toEqual([])
    expect(parsePlayersParam(["a-1", "b-2"])).toEqual(["a-1"])
  })
  it("dedupes then keeps the first 5", () => {
    expect(limitPlayers(["a", "b", "a", "c", "d", "e", "f", "g"])).toEqual(["a", "b", "c", "d", "e"])
  })
  it("builds hrefs in the Profile encoding and carries mode/act", () => {
    expect(compareHref("squad", ["Ana Banana#EUW", "b#2"], new URLSearchParams("mode=unrated&act=all&x=1"))).toBe("/s/squad/compare?players=Ana%20Banana-EUW,b-2&mode=unrated&act=all")
    expect(compareHref("squad", [], new URLSearchParams())).toBe("/s/squad/compare")
  })
})

describe("leadIndexes", () => {
  it("a player under the minimum can't lead, even with the best value", () => {
    expect(leadIndexes([50, 60, 99], [20, 30, 9], 10)).toEqual([1])
  })
  it("exactly the minimum counts; ties lead together; lower is better", () => {
    expect(leadIndexes([5, 3, 3], [10, 12, 40], 10, true)).toEqual([1, 2])
  })
  it("a partial tie leads together", () => {
    expect(leadIndexes([7, 7, 3], [20, 20, 20], 10)).toEqual([0, 1])
  })
  it("every contender tied means no lead, zeros included", () => {
    expect(leadIndexes([100, 100, 100], [20, 20, 20], 10)).toEqual([])
    expect(leadIndexes([0, 0, 0], [20, 20, 20], 10, true)).toEqual([])
  })
  it("a greyed player is left out of the all-tied check", () => {
    expect(leadIndexes([5, 5, 9], [20, 20, 3], 10)).toEqual([])
    expect(leadIndexes([5, 6, 5], [20, 20, 3], 10)).toEqual([1])
  })
  it("fewer than two contenders means no lead; null never leads", () => {
    expect(leadIndexes([50, 60, 70], [20, 5, 5], 10)).toEqual([])
    expect(leadIndexes([null, 60, 70], [20, 30, 40], 10)).toEqual([2])
  })
})
