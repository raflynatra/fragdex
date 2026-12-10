import { describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "./connection"
import { getProfileWeapons } from "./profile-weapons"
import { content, kills, matches, players } from "./schema"

describe("getProfileWeapons", () => {
  it("counts only own Weapon-type kills in counted Matches, with share, longest kill in m (blank without position), most kills first", () => {
    const { db } = openDatabase(":memory:")
    migrateDatabase(db)
    db.insert(players).values({ puuid: "p1", riotId: "Me#EUW", region: "eu", isAdmin: true }).run()
    const base = { queueId: "competitive", seasonId: "act", startedAt: 100, roundsPlayed: 13 }
    db.insert(matches).values([{ matchId: "m1", ...base }, { matchId: "m2", ...base, isCustom: true }]).run()
    db.insert(content).values({ kind: "weapon", id: "vandal", name: "Vandal", iconUrl: null, imageUrl: "art", extra: { category: "EEquippableCategory::Rifle" } }).run()
    const kill = (matchId: string, roundNo: number, weaponId: string, weaponType: string, distanceCm: number | null, killerPuuid = "p1", victimPuuid: string | null = null) =>
      ({ matchId, roundNo, timeMs: 1, killerPuuid, victimPuuid, weaponId, weaponName: weaponId, weaponType, distanceCm })
    db.insert(kills).values([
      kill("m1", 1, "vandal", "Weapon", 1500), kill("m1", 2, "vandal", "Weapon", 4250), kill("m1", 3, "vandal", "Weapon", null),
      kill("m1", 4, "ghost", "Weapon", null),
      kill("m1", 5, "showstopper", "Ability", 900),
      kill("m1", 6, "vandal", "Weapon", 9999, "other"),
      kill("m2", 1, "vandal", "Weapon", 9999),
      // deaths of p1: 2 to a vandal, 1 to an Ability, 1 to a vandal in the Excluded Match, 1 to a sheriff (p1 never killed with it, so no row)
      kill("m1", 7, "vandal", "Weapon", null, "other", "p1"), kill("m1", 8, "vandal", "Weapon", null, "other", "p1"),
      kill("m1", 9, "showstopper", "Ability", null, "other", "p1"), kill("m2", 2, "vandal", "Weapon", null, "other", "p1"),
      kill("m1", 30, "sheriff", "Weapon", null, "other", "p1"),
    ]).run()

    expect(getProfileWeapons(db, "p1", "competitive", "all")).toEqual([
      { weaponId: "vandal", name: "Vandal", category: "Rifle", artUrl: "art", kills: 3, deaths: 2, kd: 1.5, share: 75, longestKillM: 42.5 },
      { weaponId: "ghost", name: "ghost", category: null, artUrl: null, kills: 1, deaths: 0, kd: 1, share: 25, longestKillM: null },
    ])
    const unknownIds = ["11111111-1111-1111-1111-111111111111", "22222222-2222-2222-2222-222222222222"]
    db.insert(kills).values(unknownIds.map((weaponId, index) => kill("m1", 10 + index, weaponId, "Weapon", null))).run()
    db.insert(kills).values({ matchId: "m1", roundNo: 20, timeMs: 1, killerPuuid: "p1", weaponId: "", weaponName: null, weaponType: "Weapon", distanceCm: null }).run()
    const withUnknown = getProfileWeapons(db, "p1", "competitive", "all")
    expect(withUnknown.find((weapon) => weapon.name === "Unknown weapon")).toMatchObject({ weaponId: "unknown", kills: 3, deaths: 0, kd: 3 })
    expect(withUnknown.some((weapon) => weapon.name.includes("-"))).toBe(false)
    expect(getProfileWeapons(db, "nobody", "competitive", "all")).toEqual([])
  })
})
