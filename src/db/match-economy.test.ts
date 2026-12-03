import { and, eq } from "drizzle-orm"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { MatchEconomyTab } from "@/app/m/[matchId]/economy"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { players, roundEconomy } from "@/db/schema"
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
  it("averages each Team's loadout per Round and counts the squad's buy types (2 Rounds)", () => {
    const db = setup({ realRounds: 2 })
    // test-match: every player's loadout is 1000 in Round 1, 2000 in Round 2. Make Red (even) richer in Round 2.
    for (const index of [0, 2, 4, 6, 8]) db.update(roundEconomy).set({ loadoutValue: 4000 }).where(
      and(eq(roundEconomy.puuid, `p${index}`), eq(roundEconomy.roundNo, 2))).run()
    const economy = getMatchEconomy(db, getMatchDetail(db, "m1")!)
    expect(economy.rounds.map((round) => [round.roundNo, round.squadLoadout, round.enemyLoadout, round.buyType])).toEqual([
      [1, 1000, 1000, "Pistol"],
      [2, 2000, 4000, "Half"],
    ])
    // Red wins both Rounds, so the squad (Blue) won none
    expect(economy.tiles).toEqual({ Pistol: { won: 0, played: 1 }, Eco: { won: 0, played: 0 }, Half: { won: 0, played: 1 }, Full: { won: 0, played: 0 } })
  })

  it("ignores padded Surrendered Rounds (7 real Rounds)", () => {
    const db = setup({ realRounds: 7, paddedRounds: 6 })
    const economy = getMatchEconomy(db, getMatchDetail(db, "m1")!)
    expect(economy.rounds.map((round) => round.roundNo)).toEqual([1, 2, 3, 4, 5, 6, 7])
  })

  it("renders both Teams' bars per Round", () => {
    const db = setup({ realRounds: 2 })
    const html = renderToStaticMarkup(createElement(MatchEconomyTab, { economy: getMatchEconomy(db, getMatchDetail(db, "m1")!) }))
    expect(html.match(/fill-win/g)).toHaveLength(2)
    expect(html.match(/fill-loss/g)).toHaveLength(2)
    expect(html).toContain("0/1")
  })
})
