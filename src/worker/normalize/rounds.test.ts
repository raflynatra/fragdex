import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { kills, matches, matchPlayers, mmrHistory, players, roundEconomy, rounds } from "@/db/schema"
import { matchesSchema } from "@/lib/henrikdev/schemas"
import { normalizeMatch, refreshRemakeFlag } from "./normalize"
import { rebuildAll } from "./rebuild"
import { buildMatch } from "./test-match"
import { storeRawMatch } from "./raw-store"

const fixturePath = path.resolve(__dirname, "../../../tests/fixtures/henrikdev/matches-v4.json")

function setup() {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  return db
}

const derivedSnapshot = (db: ReturnType<typeof setup>) =>
  JSON.stringify([
    db.select().from(matches).all(), db.select().from(rounds).all(),
    db.select().from(roundEconomy).all(), db.select().from(kills).all(),
  ])

describe("rounds, economy and kills", () => {
  it("derives 1-based Rounds, economy and kills with assistants and distance", () => {
    const db = setup()
    storeRawMatch(db, "m1", buildMatch("m1", { realRounds: 2, paddedRounds: 2 }))
    normalizeMatch(db, "m1")

    const roundRows = db.select().from(rounds).orderBy(rounds.roundNo).all()
    expect(roundRows.map((row) => row.roundNo)).toEqual([1, 2])
    expect(roundRows[0]).toMatchObject({
      result: "Detonate", winningTeamRole: "Attacker", plantSite: "A", planterPuuid: "p0", plantMs: 40000, firstBloodPuuid: "p1", ceremonyPuuid: "p0",
    })
    expect(roundRows[1]).toMatchObject({ winningTeamRole: "Defender", defuserPuuid: "p2", defuseMs: 80000 })

    const economyRows = db.select().from(roundEconomy).all()
    expect(economyRows).toHaveLength(20) // 2 real Rounds x 10 players; padded Rounds not stored
    expect(economyRows.find((row) => row.roundNo === 2 && row.puuid === "p0"))
      .toMatchObject({ loadoutValue: 2000, remaining: 0, weaponId: "w1", armorId: "arm1" })

    const killRows = db.select().from(kills).orderBy(kills.id).all()
    expect(killRows).toHaveLength(2)
    expect(killRows[0]).toMatchObject({
      roundNo: 1, timeMs: 5000, killerPuuid: "p0", victimPuuid: "p1", weaponName: "Vandal", weaponType: "Rifle",
      distanceCm: 500, assistantPuuids: ["p2", "p4"],
    })
    expect(killRows[1]).toMatchObject({ roundNo: 2, weaponId: null, distanceCm: null, assistantPuuids: [] })
  })

  it("re-normalizing a Match does not duplicate Round rows", () => {
    const db = setup()
    storeRawMatch(db, "m1", buildMatch("m1"))
    normalizeMatch(db, "m1")
    normalizeMatch(db, "m1")
    expect(db.select().from(rounds).all()).toHaveLength(2)
    expect(db.select().from(kills).all()).toHaveLength(2)
  })

  it("rebuildAll regenerates every derived table identically from raw only", () => {
    const db = setup()
    for (const matchId of ["m1", "m2"]) {
      storeRawMatch(db, matchId, buildMatch(matchId, { paddedRounds: 1 }))
      normalizeMatch(db, matchId)
    }
    storeRawMatch(db, "bad", { metadata: { match_id: "bad" } })
    const before = derivedSnapshot(db)
    const playersBefore = JSON.stringify(db.select().from(matchPlayers).all())
    const outcome = rebuildAll(db)
    expect(outcome).toMatchObject({ total: 3, derived: 2 })
    expect(outcome.failed.map((failure) => failure.matchId)).toEqual(["bad"])
    expect(derivedSnapshot(db)).toBe(before)
    expect(JSON.stringify(db.select().from(matchPlayers).all())).toBe(playersBefore)
  })

  describe("Remake heuristic (A-4, unverified)", () => {
    const isRemake = (db: ReturnType<typeof setup>) => db.select().from(matches).get()?.isRemake

    it("flags a surrender within 3 real Rounds with no RR change", () => {
      const db = setup()
      storeRawMatch(db, "m1", buildMatch("m1", { realRounds: 2, paddedRounds: 10 }))
      normalizeMatch(db, "m1")
      expect(isRemake(db)).toBe(true)
    })

    it("does not flag a later surrender or a full Match", () => {
      const db = setup()
      storeRawMatch(db, "late", buildMatch("late", { realRounds: 4, paddedRounds: 8 }))
      storeRawMatch(db, "full", buildMatch("full", { realRounds: 2 }))
      normalizeMatch(db, "late")
      normalizeMatch(db, "full")
      expect(db.select().from(matches).all().map((row) => row.isRemake)).toEqual([false, false])
    })

    it("is cleared when an RR change exists for the Match", () => {
      const db = setup()
      db.insert(players).values({ puuid: "p0", riotId: "N0#T", region: "eu" }).run()
      storeRawMatch(db, "m1", buildMatch("m1", { realRounds: 2, paddedRounds: 10 }))
      normalizeMatch(db, "m1")
      db.insert(mmrHistory).values({ puuid: "p0", matchId: "m1", rrChange: -12, date: 1 }).run()
      refreshRemakeFlag(db, "m1")
      expect(isRemake(db)).toBe(false)
      db.update(mmrHistory).set({ rrChange: 0 }).where(eq(mmrHistory.matchId, "m1")).run()
      refreshRemakeFlag(db, "m1")
      expect(isRemake(db)).toBe(true)
    })
  })

  it.skipIf(!existsSync(fixturePath))("fixture: derived rows are consistent with the API totals", () => {
    const db = setup()
    const fixtureMatches = matchesSchema.parse(JSON.parse(readFileSync(fixturePath, "utf8"))).data
    for (const match of fixtureMatches) storeRawMatch(db, match.metadata.match_id, match)
    rebuildAll(db)

    for (const match of fixtureMatches.filter((fixtureMatch) => fixtureMatch.teams.length === 2)) {
      const matchId = match.metadata.match_id
      const realRounds = match.rounds.filter((round) => round.result !== "Surrendered")
      const roundRows = db.select().from(rounds).where(eq(rounds.matchId, matchId)).all()
      expect(roundRows.map((row) => row.roundNo).sort((a, b) => a - b)).toEqual(realRounds.map((_, index) => index + 1))

      // damage_events are receiver-keyed. The API's dealt total is the sum of ALL events (friendly fire and
      // self-damage included) minus self events of 999+ damage (suicide/environment, weapon null).
      for (const player of match.players) {
        const events = realRounds
          .flatMap((round) => round.stats.filter((stats) => stats.player.puuid === player.puuid))
          .flatMap((stats) => stats.damage_events)
        const totalDamage = events.reduce((sum, event) => sum + event.damage, 0)
        const suicideDamage = events.filter((event) => event.player.puuid === player.puuid && event.damage >= 999)
          .reduce((sum, event) => sum + event.damage, 0)
        expect(totalDamage - suicideDamage).toBe(player.stats.damage.dealt)
        expect(db.select().from(matchPlayers).where(eq(matchPlayers.puuid, player.puuid)).all()
          .find((row) => row.matchId === matchId)?.damageDealt).toBe(player.stats.damage.dealt)
      }
      const killRows = db.select().from(kills).where(eq(kills.matchId, matchId)).all()
      expect(killRows).toHaveLength(match.kills.filter((kill) => kill.round < realRounds.length).length)
      expect(db.select().from(roundEconomy).where(eq(roundEconomy.matchId, matchId)).all())
        .toHaveLength(realRounds.reduce((sum, round) => sum + round.stats.length, 0))
    }
  })
})
