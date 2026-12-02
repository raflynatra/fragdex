import { describe, expect, it } from "vitest"
import { rankColour } from "./rank-colour"

describe("rankColour", () => {
  it("drops the alpha pair of valorant-api's RRGGBBAA colour", () => {
    expect(rankColour("d4af37ff")).toBe("#d4af37")
  })
  it("falls back to grey without a colour", () => {
    expect(rankColour(null)).toBe("#8a8f98")
  })
})
