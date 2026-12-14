import { describe, expect, it } from "vitest"
import { newlyBackfilledRiotIds, type PlayerRowData } from "./player-rows"

const row = (status: PlayerRowData["status"], saved?: number): PlayerRowData => ({ id: "p1", puuid: "p1", riotId: "Ann#EUW", region: "eu", isAdmin: false, status, saved })

describe("newlyBackfilledRiotIds", () => {
  it("reports a row that went from backfilling to active", () => {
    expect(newlyBackfilledRiotIds([row("backfilling", 5)], [row("active")])).toEqual(["Ann#EUW"])
  })
  it("ignores progress ticks, first load and other transitions", () => {
    expect(newlyBackfilledRiotIds([row("backfilling", 5)], [row("backfilling", 9)])).toEqual([])
    expect(newlyBackfilledRiotIds([], [row("active")])).toEqual([])
    expect(newlyBackfilledRiotIds([row("queued")], [row("active")])).toEqual([])
  })
})
