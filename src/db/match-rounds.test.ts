import { describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { rounds } from "@/db/schema"
import { normalizeMatch } from "@/worker/normalize/normalize"
import { storeRawMatch } from "@/worker/normalize/raw-store"
import { buildMatch } from "@/worker/normalize/test-match"
import { getMatchDetail } from "./match-detail"
import { classifyRoundEnd, getMatchRounds, parseRoundParam, TIMER_EXPIRY_RESULT } from "./match-rounds"

describe("parseRoundParam", () => {
  it.each([[undefined, 1], ["abc", 1], ["0", 1], ["-2", 1], ["1.5", 1], ["99", 1], [["2", "3"], 1], ["2", 2], ["20", 20]] as const)(
    "%j -> %i", (raw, expected) => { expect(parseRoundParam(raw as string | string[] | undefined, 20)).toBe(expected) })
})

describe("classifyRoundEnd", () => {
  it("treats only the empty string as timer expiry", () => {
    expect(TIMER_EXPIRY_RESULT).toBe("")
    expect(classifyRoundEnd("")).toBe("Timer")
    expect(classifyRoundEnd("Surrendered")).toBe("Surrendered")
    expect(classifyRoundEnd("Defuse")).toBe("Defuse")
    expect(classifyRoundEnd(null)).toBe("Unknown")
    expect(classifyRoundEnd("Weird")).toBe("Unknown")
  })
})

describe("getMatchRounds", () => {
  const setup = () => {
    const { db } = openDatabase(":memory:")
    migrateDatabase(db)
    storeRawMatch(db, "m1", buildMatch("m1", { realRounds: 2, paddedRounds: 1 }))
    normalizeMatch(db, "m1")
    return db
  }
  it("takes assistants from kills data, drops padded Rounds and classifies a timer Round", () => {
    const db = setup()
    db.update(rounds).set({ result: "" }).where(eqRound(2)).run()
    const match = getMatchDetail(db, "m1")!
    const { strip, selected } = getMatchRounds(db, match, 1)
    expect(strip.map((stripRound) => stripRound.endType)).toEqual(["Detonate", "Timer"])
    expect(selected!.kills[0].assistants).toEqual(["N2#T", "N4#T"])
    expect(selected!.kills[0]).not.toHaveProperty("isHeadshot")
    // p0 is on the Red Team; with no Tracked Players the squad Team is the first one (Blue)
    expect(selected!.kills[0]).toMatchObject({ killerIsTracked: false, killerIsSquadTeam: false, victimIsTracked: false })
    expect(selected!.squadBuy.bankAfter).toBeTypeOf("number")
    expect(selected!.enemyBuy.bankAfter).toBeTypeOf("number")
  })
})

import { and, eq } from "drizzle-orm"
function eqRound(roundNo: number) { return and(eq(rounds.matchId, "m1"), eq(rounds.roundNo, roundNo)) }
