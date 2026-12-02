import Database from "better-sqlite3"
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { matchesSchema } from "@/lib/henrikdev/schemas"
import { seedFixtureDatabase } from "./seed-fixtures"

const fixturesDirectory = path.resolve(__dirname, "../../tests/fixtures")
// tests/ is gitignored, so recorded fixtures are absent in CI; these tests skip then.
const hasFixtures = existsSync(path.join(fixturesDirectory, "henrikdev/matches-v4.json")) && existsSync(path.join(fixturesDirectory, "valorant-api/seasons.json"))

/** Every table's rows in rowid order (blobs as hex), so equal dumps mean equal content. */
function dumpDatabase(databasePath: string) {
  const sqlite = new Database(databasePath, { readonly: true })
  const tableNames = sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name != 'sqlite_sequence' ORDER BY name").all() as { name: string }[]
  const dump = Object.fromEntries(tableNames.map(({ name }) => [
    name,
    (sqlite.prepare(`SELECT * FROM "${name}" ORDER BY rowid`).all() as Record<string, unknown>[])
      .map((row) => Object.fromEntries(Object.entries(row).map(([column, value]) => [column, Buffer.isBuffer(value) ? value.toString("hex") : value]))),
  ]))
  sqlite.close()
  return dump
}

describe.skipIf(!hasFixtures)("seedFixtureDatabase", () => {
  const workDirectory = mkdtempSync(path.join(tmpdir(), "fragdex-seed-"))
  afterAll(() => { try { rmSync(workDirectory, { recursive: true, force: true }) } catch { /* Windows can keep the directory locked; the OS temp dir cleans up */ } })

  it("normalizes every fixture Match (none skipped silently) and loads content and RR history", async () => {
    const fixtureMatchCount = matchesSchema.parse(JSON.parse(readFileSync(path.join(fixturesDirectory, "henrikdev/matches-v4.json"), "utf8"))).data.length
    const result = await seedFixtureDatabase(path.join(workDirectory, "once.db"), fixturesDirectory)
    expect(result.matches).toBe(fixtureMatchCount)
    expect(result.derived + result.rawOnly).toBe(fixtureMatchCount)
    expect(result.rawOnly).toBe(2) // the two 8-Team Matches stay raw only by design
    expect(result.contentRows).toBeGreaterThan(0)
    expect(result.mmrRows).toBeGreaterThan(0)
    const dump = dumpDatabase(path.join(workDirectory, "once.db"))
    expect(dump.raw_matches).toHaveLength(fixtureMatchCount)
    expect(dump.matches).toHaveLength(result.derived)
  })

  it("gives identical content when seeded again over the same file", async () => {
    const databasePath = path.join(workDirectory, "twice.db")
    await seedFixtureDatabase(databasePath, fixturesDirectory)
    const firstDump = dumpDatabase(databasePath)
    await seedFixtureDatabase(databasePath, fixturesDirectory)
    expect(dumpDatabase(databasePath)).toEqual(firstDump)
  })

  it("refuses to overwrite a database it did not create", async () => {
    const realDatabasePath = path.join(workDirectory, "real.db")
    const realDatabase = new Database(realDatabasePath)
    realDatabase.exec("CREATE TABLE players (puuid TEXT)")
    realDatabase.close()
    await expect(seedFixtureDatabase(realDatabasePath, fixturesDirectory)).rejects.toThrow(/not a fixture database/)
    writeFileSync(path.join(workDirectory, "junk.db"), "not sqlite")
    await expect(seedFixtureDatabase(path.join(workDirectory, "junk.db"), fixturesDirectory)).rejects.toThrow(/not a fixture database/)
  })
})
