import Database from "better-sqlite3"
import { existsSync, readFileSync, rmSync } from "node:fs"
import path from "node:path"
import { refreshContentIfStale } from "@/content/cache"
import { mmrHistory, playerAliases, players, rawMatches } from "@/db/schema"
import { accountSchema, matchesSchema, mmrHistorySchema } from "@/lib/henrikdev/schemas"
import { normalizeMatch } from "@/worker/normalize/normalize"
import { migrateLegacyPlayersIntoSquad } from "@/worker/squad-migration"
import { storeRawMatch } from "@/worker/normalize/raw-store"
import { migrateDatabase, openDatabase } from "@/db/connection"

/** `PRAGMA user_version` stamped on seeded databases; only a file carrying it may be rebuilt. */
export const FIXTURE_DB_MARKER = 40
export const DEFAULT_FIXTURE_DB_PATH = "data/fragdex.fixture.db"
/** Pinned stand-in for "now" (fetched_at, last_seen_at, backfill_done_at), so reruns are identical. */
export const FIXTURE_NOW = Date.UTC(2026, 10, 30)

const contentEndpointFiles: Record<string, string> = {
  "/v1/agents": "agents.json", "/v1/maps": "maps.json", "/v1/competitivetiers": "competitivetiers.json",
  "/v1/weapons": "weapons.json", "/v1/seasons": "seasons.json",
}

/** Frees `databasePath` for a fresh seed: a missing file is fine, a fixture DB is deleted, anything else is refused. */
function prepareDatabaseFile(databasePath: string) {
  if (databasePath === ":memory:" || !existsSync(databasePath)) return
  let userVersion: unknown
  try {
    const existing = new Database(databasePath, { readonly: true })
    userVersion = existing.pragma("user_version", { simple: true })
    existing.close()
  } catch {
    userVersion = null
  }
  if (userVersion !== FIXTURE_DB_MARKER) {
    throw new Error(`Refusing to overwrite "${databasePath}": it is not a fixture database (seed only rebuilds files it created).`)
  }
  for (const suffix of ["", "-wal", "-shm"]) rmSync(databasePath + suffix, { force: true })
}

/**
 * Builds a fixture database from the anonymised recordings in `fixturesDirectory`: migrates, registers the recorded
 * account as the Tracked Player, fills the content cache, stores every raw Match, normalizes them all and loads the
 * RR history. Deterministic: no clock or random values. Matches without exactly 2 Teams stay raw only, by design
 * (normalizeMatch); they are counted in `rawOnly`, never dropped.
 */
export async function seedFixtureDatabase(databasePath: string, fixturesDirectory = "tests/fixtures") {
  const readFixture = (relativePath: string) => JSON.parse(readFileSync(path.join(fixturesDirectory, relativePath), "utf8"))
  const account = accountSchema.parse(readFixture("henrikdev/account-v1.json")).data
  const fixtureMatches = matchesSchema.parse(readFixture("henrikdev/matches-v4.json")).data
  const { history } = mmrHistorySchema.parse(readFixture("henrikdev/mmr-history-v2.json")).data
  // Parse the raw JSON again (schemas strip fields) so the stored blob is the full recorded Match (ADR-4).
  const rawFixtureMatches: { metadata: { match_id: string } }[] = readFixture("henrikdev/matches-v4.json").data

  prepareDatabaseFile(databasePath)
  const { sqlite, db } = openDatabase(databasePath)
  try {
    migrateDatabase(db)
    const riotId = `${account.name}#${account.tag}`
    db.insert(players).values({ puuid: account.puuid, riotId, region: account.region, isAdmin: true, backfillDoneAt: FIXTURE_NOW, cardId: account.card?.id }).run()
    db.insert(playerAliases).values({ riotId: riotId.toLowerCase(), puuid: account.puuid, lastSeenAt: FIXTURE_NOW }).run()
    migrateLegacyPlayersIntoSquad(db, () => FIXTURE_NOW) // what the worker does at start: the player lands in the Squad "Squad"

    for (const rawMatch of rawFixtureMatches) storeRawMatch(db, rawMatch.metadata.match_id, rawMatch, FIXTURE_NOW)
    let derived = 0
    for (const { metadata } of fixtureMatches) if (normalizeMatch(db, metadata.match_id).derived) derived++
    const rawOnly = fixtureMatches.length - derived
    const expectedRawOnly = fixtureMatches.filter((match) => match.teams.length !== 2).length
    const storedCount = db.select().from(rawMatches).all().length
    if (storedCount !== fixtureMatches.length || rawOnly !== expectedRawOnly) {
      throw new Error(`Fixture Matches not all normalized: ${fixtureMatches.length} in fixtures, ${storedCount} stored, ${derived} derived, ${rawOnly} raw only (${expectedRawOnly} expected)`)
    }

    // Content comes from the recorded valorant-api files through the real refresh path, with a fetch that reads them.
    const contentFetch = (async (input: string | URL | Request) => {
      const fileName = contentEndpointFiles[new URL(String(input)).pathname]
      return Response.json(readFixture(`valorant-api/${fileName}`))
    }) as typeof fetch
    const contentResult = await refreshContentIfStale(db, contentFetch)
    if (!contentResult.refreshed) throw new Error(`Content cache not seeded: ${"error" in contentResult ? contentResult.error : "already fresh"}`)

    for (const entry of history) {
      db.insert(mmrHistory).values({
        puuid: account.puuid, matchId: entry.match_id, rr: entry.rr, rrChange: entry.last_change, rrBefore: entry.rr_before_update,
        elo: entry.elo, tierId: entry.tier.id, tierBeforeId: entry.tier_before_update.id, seasonId: entry.season.id,
        date: Date.parse(entry.date), isPlacement: entry.is_placement_match,
      }).onConflictDoNothing().run()
    }
    if (databasePath !== ":memory:") sqlite.pragma(`user_version = ${FIXTURE_DB_MARKER}`)
    return { matches: fixtureMatches.length, derived, rawOnly, contentRows: contentResult.rows, mmrRows: history.length }
  } finally {
    sqlite.close()
  }
}
