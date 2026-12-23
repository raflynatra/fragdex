import { describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "./connection"
import { getPlayedModes } from "./modes"
import { matches } from "./schema"
import { resolveMode } from "@/lib/act-filter"

function addMatch(db: ReturnType<typeof openDatabase>["db"], matchId: string, overrides: Partial<typeof matches.$inferInsert>) {
  db.insert(matches).values({ matchId, queueId: "competitive", startedAt: 1, roundsPlayed: 10, ...overrides }).run()
}

describe("getPlayedModes", () => {
  it("lists Competitive first even with no Matches", () => {
    const { db } = openDatabase(":memory:")
    migrateDatabase(db)
    expect(getPlayedModes(db)).toEqual([{ value: "competitive", label: "Competitive" }])
  })

  it("lists played non-Excluded Modes with labels, and hides Modes without a name or an id", () => {
    const { db } = openDatabase(":memory:")
    migrateDatabase(db)
    addMatch(db, "a", { queueId: "unrated" })
    addMatch(db, "b", { queueId: "newmode" })
    addMatch(db, "blank", { queueId: "" })
    addMatch(db, "c", { queueId: "deathmatch", isCustom: true })
    addMatch(db, "d", { queueId: "spikerush", isRemake: true })
    expect(getPlayedModes(db)).toEqual([
      { value: "competitive", label: "Competitive" },
      { value: "unrated", label: "Unrated" },
    ])
  })
})

describe("resolveMode", () => {
  it("accepts a played Mode and falls back to Competitive otherwise", () => {
    const modeIds = ["competitive", "unrated"]
    expect(resolveMode("unrated", modeIds)).toBe("unrated")
    expect(resolveMode(["unrated"], modeIds)).toBe("unrated")
    expect(resolveMode("bogus", modeIds)).toBe("competitive")
    expect(resolveMode(undefined, modeIds)).toBe("competitive")
  })
})
