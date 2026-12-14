import { describe, expect, it } from "vitest"
import { formatUndoTimeLeft, UNDO_WINDOW_MS, validateRegionInput, validateRiotIdInput } from "./tracked-player-input"

describe("validateRiotIdInput", () => {
  it("trims and accepts Name#Tag", () => {
    expect(validateRiotIdInput("  ana#4040 ")).toEqual({ ok: true, value: "ana#4040" })
    expect(validateRiotIdInput("Name With Space#Ab12")).toEqual({ ok: true, value: "Name With Space#Ab12" })
  })
  it("rejects empty input with the empty message", () => {
    expect(validateRiotIdInput("   ")).toEqual({ ok: false, error: "Enter a Riot ID, like Name#1234." })
    expect(validateRiotIdInput(undefined)).toMatchObject({ ok: false })
  })
  it.each(["ana", "an#4040", "ana#12", "ana#123456", "ana#40-0", "a#b#cccc", "#4040", "seventeencharsname#1234"])("rejects %s as a bad format", (riotId) => {
    expect(validateRiotIdInput(riotId)).toMatchObject({ ok: false, error: expect.stringContaining("Name#Tag") })
  })
})

describe("validateRegionInput", () => {
  it("accepts the six regions, case-insensitively", () => {
    for (const region of ["ap", "eu", "na", "kr", "latam", "br"]) expect(validateRegionInput(region)).toEqual({ ok: true, value: region })
    expect(validateRegionInput("EU")).toEqual({ ok: true, value: "eu" })
  })
  it("rejects anything else", () => {
    expect(validateRegionInput("xx")).toMatchObject({ ok: false })
    expect(validateRegionInput(null)).toMatchObject({ ok: false })
  })
})

describe("formatUndoTimeLeft", () => {
  it("counts down from 24 h and clamps at 0", () => {
    expect(formatUndoTimeLeft(1_000, 1_000)).toBe("24h 0m left")
    expect(formatUndoTimeLeft(0, 60_000)).toBe("23h 59m left")
    expect(formatUndoTimeLeft(0, UNDO_WINDOW_MS + 5_000)).toBe("0h 0m left")
  })
})
