import { afterEach, describe, expect, it } from "vitest"
import { homeEmptyKind, isToday, isUnderRankThreshold, resultOf, winPercent } from "./directory"

describe("directory helpers", () => {
  it("Win% excludes draws and is null with no decided Match", () => {
    expect(winPercent(3, 1)).toBe(75)
    expect(winPercent(0, 0)).toBeNull()
  })
  it("flags fewer than 10 Matches", () => {
    expect(isUnderRankThreshold(9)).toBe(true)
    expect(isUnderRankThreshold(10)).toBe(false)
  })
  it("scores equal rounds as a draw", () => {
    expect(resultOf(false, 12, 12)).toBe("D")
    expect(resultOf(true, 13, 5)).toBe("W")
    expect(resultOf(false, 5, 13)).toBe("L")
  })
  it("tells the empty states apart", () => {
    expect(homeEmptyKind([])).toBe("no-players")
    expect(homeEmptyKind([{ matchCount: 0 }])).toBe("no-matches")
    expect(homeEmptyKind([{ matchCount: 0 }, { matchCount: 2 }])).toBeNull()
  })
})

describe("Today in the Admin time zone", () => {
  const originalTimeZone = process.env.TZ
  afterEach(() => {
    if (originalTimeZone === undefined) delete process.env.TZ
    else process.env.TZ = originalTimeZone
  })
  it("the same instant is today or yesterday depending on TZ", () => {
    const nowMs = Date.parse("2026-12-01T20:00:00Z")
    const lateMatchMs = Date.parse("2026-12-01T17:00:00Z")
    process.env.TZ = "UTC"
    expect(isToday(lateMatchMs, nowMs)).toBe(true)
    process.env.TZ = "Asia/Jakarta" // UTC+7: the Match is 00:00 on Dec 2, now is 03:00 Dec 2
    expect(isToday(lateMatchMs, nowMs)).toBe(true)
    expect(isToday(Date.parse("2026-12-01T16:00:00Z"), nowMs)).toBe(false)
  })
})
