import { existsSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "./connection"
import { matches, mmrHistory, players } from "./schema"

const expectedTables = [
  "accounts", "content", "kills", "match_players", "match_teams", "matches", "mmr_history",
  "player_aliases", "player_invites", "players", "raw_matches", "round_economy", "rounds", "sessions", "squad_api_keys", "squad_members", "squad_players", "squads", "sync_jobs", "users", "verifications",
]
const expectedIndexes = [
  "kills_match_round_time_idx", "match_players_match_party_idx", "match_players_puuid_match_idx",
  "matches_queue_season_started_idx", "mmr_history_puuid_date_idx", "squad_members_user_idx", "squad_players_puuid_idx", "sync_jobs_status_created_idx",
]

function listNames(sqlite: ReturnType<typeof openDatabase>["sqlite"], type: "table" | "index") {
  return (
    sqlite
      .prepare(`select name from sqlite_master where type = ? and name not like 'sqlite_%' and name not like '\\_\\_%' escape '\\' order by name`)
      .all(type) as { name: string }[]
  ).map((row) => row.name)
}

const temporaryDirectories: string[] = []
afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

describe("database foundation", () => {
  it("migrates an in-memory database with all tables and indexes", () => {
    const { sqlite, db } = openDatabase(":memory:")
    migrateDatabase(db)
    expect(listNames(sqlite, "table")).toEqual(expectedTables)
    expect(listNames(sqlite, "index").filter((name) => expectedIndexes.includes(name))).toEqual(expectedIndexes)
  })

  it("migrates an empty file database with WAL, busy timeout and foreign keys", () => {
    const directory = mkdtempSync(path.join(tmpdir(), "fragdex-"))
    temporaryDirectories.push(directory)
    const { sqlite, db } = openDatabase(path.join(directory, "test.db"))
    migrateDatabase(db)
    expect(listNames(sqlite, "table")).toEqual(expectedTables)
    expect(sqlite.pragma("journal_mode", { simple: true })).toBe("wal")
    expect(sqlite.pragma("busy_timeout", { simple: true })).toBe(5000)
    expect(sqlite.pragma("foreign_keys", { simple: true })).toBe(1)
    sqlite.close()
  })

  it("creates missing parent folders for a file database and still opens :memory:", () => {
    const directory = mkdtempSync(path.join(tmpdir(), "fragdex-"))
    temporaryDirectories.push(directory)
    const nestedPath = path.join(directory, "missing", "nested", "fragdex.db")
    const { sqlite } = openDatabase(nestedPath)
    expect(existsSync(nestedPath)).toBe(true)
    expect(sqlite.pragma("journal_mode", { simple: true })).toBe("wal")
    sqlite.close()
    const memory = openDatabase(":memory:")
    expect(memory.sqlite.open).toBe(true)
    memory.sqlite.close()
  })

  it("stores a shared Match once and one mmr_history row per player and Match", () => {
    const { sqlite, db } = openDatabase(":memory:")
    migrateDatabase(db)
    db.insert(players).values([
      { puuid: "a", riotId: "A#1", region: "eu" },
      { puuid: "b", riotId: "B#1", region: "eu" },
    ]).run()
    db.insert(matches).values({ matchId: "m1", queueId: "competitive", startedAt: 1, roundsPlayed: 20 }).run()
    expect(() =>
      db.insert(matches).values({ matchId: "m1", queueId: "competitive", startedAt: 1, roundsPlayed: 20 }).run(),
    ).toThrow()
    db.insert(mmrHistory).values([
      { puuid: "a", matchId: "m1", date: 1 },
      { puuid: "b", matchId: "m1", date: 1 },
    ]).run()
    expect(() => db.insert(mmrHistory).values({ puuid: "a", matchId: "m1", date: 2 }).run()).toThrow()
    expect(sqlite.prepare("select count(*) as total from matches").get()).toEqual({ total: 1 })
    expect(sqlite.prepare("select count(*) as total from mmr_history").get()).toEqual({ total: 2 })
  })
})
