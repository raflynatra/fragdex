import { describe, expect, it } from "vitest"
import { getMainAgentIds } from "@/content/cache"
import { migrateDatabase, openDatabase } from "./connection"
import { getProfileAgents, getProfileAgentStats } from "./profile-agents"
import { matches, matchPlayers, matchTeams, players } from "./schema"

function createDatabase() {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  db.insert(players).values({ puuid: "p1", riotId: "Me#EUW", region: "eu", isAdmin: true }).run()
  const addMatch = (matchId: string, agentId: string | null, roundsWon: number, roundsLost: number, own: Partial<typeof matchPlayers.$inferInsert> = {}, extra: Partial<typeof matches.$inferInsert> = {}) => {
    db.insert(matches).values({ matchId, queueId: "competitive", seasonId: "act", startedAt: 100, roundsPlayed: roundsWon + roundsLost, ...extra }).run()
    db.insert(matchTeams).values({ matchId, teamId: "Red", roundsWon, roundsLost, won: roundsWon > roundsLost }).run()
    db.insert(matchPlayers).values({
      matchId, puuid: "p1", riotId: "p1", teamId: "Red", agentId, score: 0, kills: 0, deaths: 0, assists: 0, headshots: 0, bodyshots: 0, legshots: 0,
      damageDealt: 0, damageReceived: 0, ...own,
    }).run()
  }
  return { db, addMatch }
}

describe("getProfileAgentStats", () => {
  it("is empty without Matches", () => {
    expect(getProfileAgentStats(createDatabase().db, "p1", "competitive", "all")).toEqual([])
  })

  it("matches hand-computed values per agent (draw out of Win%, Excluded Matches ignored, ties by agent id)", () => {
    const { db, addMatch } = createDatabase()
    // Jett: win 13-5 (18 rounds), loss 5-13 (18), draw 10-10 (20): 56 Rounds.
    addMatch("j1", "jett", 13, 5, { score: 4500, kills: 20, deaths: 10, damageDealt: 3000, headshots: 10, bodyshots: 30, legshots: 10 })
    addMatch("j2", "jett", 5, 13, { score: 3600, kills: 10, deaths: 20, damageDealt: 2000, headshots: 5, bodyshots: 15, legshots: 0 })
    addMatch("j3", "jett", 10, 10, { score: 4000, kills: 15, deaths: 10, damageDealt: 2600, headshots: 5, bodyshots: 5, legshots: 0 })
    // Sage and Reyna tie on 1 Match: Reyna (id "reyna") first.
    addMatch("s1", "sage", 13, 0, { score: 3250, kills: 5, deaths: 0, damageDealt: 1300 })
    addMatch("r1", "reyna", 7, 13, { score: 2000, kills: 8, deaths: 16 })
    addMatch("custom", "sage", 13, 0, { score: 9999, kills: 99 }, { isCustom: true })
    addMatch("remake", "sage", 1, 0, { score: 9999 }, { isRemake: true })
    addMatch("other-act", "sage", 13, 0, {}, { seasonId: "old" })

    const [jett, reyna, sage] = getProfileAgentStats(db, "p1", "competitive", "act")
    expect([jett.agentId, reyna.agentId, sage.agentId]).toEqual(["jett", "reyna", "sage"])
    expect(jett).toEqual({
      agentId: "jett", matches: 3, share: 60, winPercent: 50, // 1 W / (1 W + 1 L)
      kd: 45 / 40, acs: 12100 / 56, adr: 7600 / 56, hsPercent: 25,
    })
    expect(sage).toMatchObject({ matches: 1, share: 20, winPercent: 100, kd: null, acs: 3250 / 13, hsPercent: null }) // no deaths, no shots
    expect(reyna).toMatchObject({ winPercent: 0, kd: 0.5 })
    // The main agent is the most played, by the same ordering.
    expect(getMainAgentIds(db, "act").get("p1")).toBe("jett")
  })

  it("agrees with getMainAgentIds on a tie", () => {
    const { db, addMatch } = createDatabase()
    addMatch("a", "sage", 13, 0)
    addMatch("b", "reyna", 13, 0)
    expect(getProfileAgentStats(db, "p1", "competitive", "all")[0].agentId).toBe("reyna")
    expect(getMainAgentIds(db, "all").get("p1")).toBe("reyna")
  })

  it("falls back to the agent id as name when absent from the content cache", () => {
    const { db, addMatch } = createDatabase()
    addMatch("u", "mystery", 13, 0)
    expect(getProfileAgents(db, "p1", "competitive", "all")[0]).toMatchObject({ name: "mystery", iconUrl: null, portraitUrl: null })
  })

  it("shows a null Win% when only draws were played", () => {
    const { db, addMatch } = createDatabase()
    addMatch("d", "jett", 10, 10)
    expect(getProfileAgentStats(db, "p1", "competitive", "all")[0].winPercent).toBeNull()
  })
})
