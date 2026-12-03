import { describe, expect, it } from "vitest"
import { isProfileTab, parseRiotIdSegment } from "./profile"

describe("parseRiotIdSegment", () => {
  it("splits at the last dash and decodes", () => {
    expect(parseRiotIdSegment("Ana-EUW")).toBe("Ana#EUW")
    expect(parseRiotIdSegment("a-b%20c-123")).toBe("a-b c#123")
  })
  it("rejects malformed segments", () => {
    expect(parseRiotIdSegment("nodash")).toBeNull()
    expect(parseRiotIdSegment("-tag")).toBeNull()
    expect(parseRiotIdSegment("name-")).toBeNull()
    expect(parseRiotIdSegment("%E0%A4%A")).toBeNull()
  })
})

describe("isProfileTab", () => {
  it("accepts the six tabs only", () => {
    expect(isProfileTab("weapons")).toBe(true)
    expect(isProfileTab("compare")).toBe(false)
  })
})
