import { describe, expect, it } from "vitest"
import { rrBarPercent } from "./rr-progress"

describe("rrBarPercent", () => {
  it("clamps the bar to 0-100", () => {
    expect(rrBarPercent(-5)).toBe(0)
    expect(rrBarPercent(42)).toBe(42)
    expect(rrBarPercent(250)).toBe(100)
  })
})
