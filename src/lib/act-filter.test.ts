import { describe, expect, it } from "vitest"
import { carryParams, profileHref, resolveAct } from "./act-filter"

const actSeasonIds = ["newest", "older"]

describe("resolveAct", () => {
  it("defaults to the newest Act", () => {
    expect(resolveAct(undefined, actSeasonIds)).toBe("newest")
  })
  it("keeps a known Act and All-time", () => {
    expect(resolveAct("older", actSeasonIds)).toBe("older")
    expect(resolveAct("all", actSeasonIds)).toBe("all")
  })
  it("falls back for unknown values and takes the first of repeats", () => {
    expect(resolveAct("nope", actSeasonIds)).toBe("newest")
    expect(resolveAct(["older", "newest"], actSeasonIds)).toBe("older")
  })
  it("is null with no Acts, except All-time", () => {
    expect(resolveAct("x", [])).toBeNull()
    expect(resolveAct("all", [])).toBe("all")
  })
})

describe("carryParams", () => {
  it("copies only mode and act", () => {
    expect(carryParams("/squad", new URLSearchParams("act=older&mode=unrated&tab=x"))).toBe("/squad?mode=unrated&act=older")
  })
  it("leaves the href alone with nothing to carry", () => {
    expect(carryParams("/squad", new URLSearchParams("tab=x"))).toBe("/squad")
  })
})

it("profileHref maps name#tag to name-tag", () => {
  expect(profileHref("squad", "Some Name#EUW")).toBe("/s/squad/p/Some%20Name-EUW")
})

describe("resolveAct per Mode", () => {
  it("falls back to the Mode's own newest Act, not another Mode's", () => {
    expect(resolveAct("competitive-only-act", ["unrated-act"])).toBe("unrated-act")
    expect(resolveAct("all", ["unrated-act"])).toBe("all")
  })
})
