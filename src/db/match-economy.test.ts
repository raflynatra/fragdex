import { getActiveTrackedPuuids } from "./tracked-players"
import { and, eq } from "drizzle-orm"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { MatchEconomyTab } from "@/app/s/[squadSlug]/m/[matchId]/economy"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { players, roundEconomy, rounds } from "@/db/schema"
import { normalizeMatch } from "@/worker/normalize/normalize"
import { storeRawMatch } from "@/worker/normalize/raw-store"
import { buildMatch } from "@/worker/normalize/test-match"
import { classifyBuy, getMatchEconomy } from "./match-economy"
import { getMatchDetail } from "./match-detail"

describe("classifyBuy", () => {
  it.each([
    [2, 0, "Eco"], [2, 1499, "Eco"], [2, 1500, "Half"], [2, 3899, "Half"], [2, 3900, "Full"], [20, 9000, "Full"],
    [1, 0, "Pistol"], [1, 9000, "Pistol"], [13, 4500, "Pistol"], [13, 100, "Pistol"],
  ] as const)("round %i value %i is %s", (roundNo, value, expected) => {
    expect(classifyBuy(roundNo, value)).toBe(expected)
  })
})

function setup(options: { realRounds: number; paddedRounds?: number }) {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  storeRawMatch(db, "m1", buildMatch("m1", options))
  normalizeMatch(db, "m1")
  db.insert(players).values([1, 3].map((index) => ({ puuid: `p${index}`, riotId: `N${index}#T`, region: "eu" }))).run() // Blue is the squad Team
  return db
}

describe("getMatchEconomy", () => {
  it("averages each Team's loadout per Round and counts the two Tracked Players' buy types (2 Rounds)", () => {
    const db = setup({ realRounds: 2 })
    // test-match: every player's loadout is 1000 in Round 1, 2000 in Round 2. Make Red (even) richer in Round 2.
    for (const index of [0, 2, 4, 6, 8]) db.update(roundEconomy).set({ loadoutValue: 4000 }).where(
      and(eq(roundEconomy.puuid, `p${index}`), eq(roundEconomy.roundNo, 2))).run()
    const economy = getMatchEconomy(db, getMatchDetail(db, getActiveTrackedPuuids(db), "m1")!)
    expect(economy.rounds.map((round) => [round.roundNo, round.squadLoadout, round.enemyLoadout, round.buyType])).toEqual([
      [1, 1000, 1000, "Pistol"],
      [2, 2000, 4000, "Half"],
    ])
    // Red wins both Rounds, so tracked p1 and p3 (Blue) won none: 2 player-Rounds each
    expect(economy.tiles).toEqual({ Pistol: { won: 0, played: 2 }, Eco: { won: 0, played: 0 }, Half: { won: 0, played: 2 }, Full: { won: 0, played: 0 } })
  })

  it("ignores padded Surrendered Rounds (7 real Rounds)", () => {
    const db = setup({ realRounds: 7, paddedRounds: 6 })
    const economy = getMatchEconomy(db, getMatchDetail(db, getActiveTrackedPuuids(db), "m1")!)
    expect(economy.rounds.map((round) => round.roundNo)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(Object.values(economy.tiles).reduce((total, tile) => total + tile.played, 0)).toBe(14) // 7 Rounds x 2 tracked
  })

  const setLoadout = (db: ReturnType<typeof setup>, puuid: string, roundNo: number, loadoutValue: number | null) =>
    db.update(roundEconomy).set({ loadoutValue }).where(and(eq(roundEconomy.puuid, puuid), eq(roundEconomy.roundNo, roundNo))).run()

  it("classifies each Tracked Player's own loadout; enemies and non-tracked teammates are ignored", () => {
    const db = setup({ realRounds: 3 })
    // Blue wins Round 2 only. Tracked: p1, p3. Non-tracked teammate: p5. Enemy: p0.
    db.update(rounds).set({ winningTeam: "Blue" }).where(eq(rounds.roundNo, 2)).run()
    setLoadout(db, "p1", 2, 1499); setLoadout(db, "p3", 2, 1500)
    setLoadout(db, "p5", 2, 9000); setLoadout(db, "p0", 2, 9000)
    setLoadout(db, "p1", 3, 3899); setLoadout(db, "p3", 3, 3900)
    const { tiles } = getMatchEconomy(db, getMatchDetail(db, getActiveTrackedPuuids(db), "m1")!)
    expect(tiles).toEqual({
      Pistol: { won: 0, played: 2 }, // Round 1 (Red won), both players
      Eco: { won: 1, played: 1 }, // p1 1499 in Round 2 (won)
      Half: { won: 1, played: 2 }, // p3 1500 in Round 2 (won), p1 3899 in Round 3 (lost)
      Full: { won: 0, played: 1 }, // p3 3900 in Round 3 (lost)
    })
  })

  it("counts Rounds 1 and 13 as Pistol and skips a null loadout everywhere", () => {
    const db = setup({ realRounds: 13 })
    db.update(roundEconomy).set({ loadoutValue: 2000 }).run() // everyone Half unless Pistol
    setLoadout(db, "p1", 1, null) // no data: skipped, not Pistol
    setLoadout(db, "p3", 13, null)
    setLoadout(db, "p1", 13, 5000) // Pistol despite the value
    const { tiles } = getMatchEconomy(db, getMatchDetail(db, getActiveTrackedPuuids(db), "m1")!)
    expect(tiles.Pistol).toEqual({ won: 0, played: 2 }) // p3 Round 1, p1 Round 13
    expect(tiles.Half).toEqual({ won: 0, played: 22 }) // Rounds 2-12 x 2 players
    expect(tiles.Full.played + tiles.Eco.played).toBe(0)
  })

  it("shows the empty state when Rounds exist but every loadout is null", () => {
    const db = setup({ realRounds: 3 })
    db.update(roundEconomy).set({ loadoutValue: null }).run()
    const economy = getMatchEconomy(db, getMatchDetail(db, getActiveTrackedPuuids(db), "m1")!)
    expect(economy.rounds).toEqual([])
    expect(renderToStaticMarkup(createElement(MatchEconomyTab, { economy }))).toContain("No economy data for this Match.")
  })

  it("draws a placeholder, not a zero bar, for a null mean and lists every Round in an sr-only table", () => {
    const db = setup({ realRounds: 2 })
    for (const index of [0, 2, 4, 6, 8]) setLoadout(db, `p${index}`, 2, null)
    const html = renderToStaticMarkup(createElement(MatchEconomyTab, { economy: getMatchEconomy(db, getMatchDetail(db, getActiveTrackedPuuids(db), "m1")!) }))
    expect(html).toContain("Round 2 enemy: no data")
    expect(html.match(/fill-slate-400/g)).toHaveLength(1)
    expect(html).toContain("sr-only")
    expect(html).toContain("<td>No data</td>")
  })

  it("renders both Teams' bars per Round", () => {
    const db = setup({ realRounds: 2 })
    const html = renderToStaticMarkup(createElement(MatchEconomyTab, { economy: getMatchEconomy(db, getMatchDetail(db, getActiveTrackedPuuids(db), "m1")!) }))
    expect(html.match(/fill-primary/g)).toHaveLength(2)
    expect(html.match(/fill-slate-400/g)).toHaveLength(2)
    expect(html).toContain("0/2")
  })
})

describe("economy chart extras", () => {
  it("flags the swap from stored round sides and draws the halftime line + n% won", () => {
    const db = setup({ realRounds: 3 })
    const economy = getMatchEconomy(db, getMatchDetail(db, getActiveTrackedPuuids(db), "m1")!)
    // test-match: Red wins Round 1 as Attacker, then as Defender, so the squad (Blue) flips side before Round 2
    expect(economy.rounds.map((round) => round.swapBefore)).toEqual([false, true, false])
    const html = renderToStaticMarkup(createElement(MatchEconomyTab, { economy }))
    expect(html).toContain("stroke-dasharray=\"2 2\"")
    expect(html).toContain("0% won")
    expect(html).toContain("1k")
  })
})
