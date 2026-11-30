import { expect, it } from "vitest"
import { formatAcs, formatKd } from "./format-stat"

it("rounds ACS, fixes K/D to 2 decimals, null is an em dash", () => {
  expect(formatAcs(212.6)).toBe("213")
  expect(formatKd(1.256)).toBe("1.26")
  expect(formatAcs(null)).toBe("—")
  expect(formatKd(null)).toBe("—")
})
