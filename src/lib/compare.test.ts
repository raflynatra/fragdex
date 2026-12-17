import { describe, expect, it } from "vitest"
import { bestIndexes, compareHref, limitPlayers, parsePlayersParam } from "./compare"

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
