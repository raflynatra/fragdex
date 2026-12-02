import { describe, expect, it } from "vitest"
import { formatAcs, formatKd, formatPercent, formatPerformanceScore, formatStat } from "./format-stat"

it("rounds ACS, fixes K/D to 2 decimals, null is an em dash", () => {
  expect(formatAcs(212.6)).toBe("213")
  expect(formatKd(1.256)).toBe("1.26")
  expect(formatAcs(null)).toBe("—")
  expect(formatKd(null)).toBe("—")
})

describe("zero division and missing stats", () => {
  it("shows an en dash for zero division and an em dash for a missing Performance Score", () => {
    expect(formatStat(null)).toBe("–")
    expect(formatPercent(null)).toBe("–")
    expect(formatPerformanceScore(null)).toBe("—")
    expect(formatStat(3.5, 2)).toBe("3.50")
    expect(formatPercent(30)).toBe("30.0%")
    expect(formatPerformanceScore(299.6)).toBe("300")
  })
})
