import { rmSync } from "node:fs"
import { openDatabase } from "@/db/connection"
import { playerAliases, players } from "@/db/schema"
import { FIXTURE_NOW, seedFixtureDatabase } from "@/worker/seed-fixtures"
import { seedSignedInUser } from "./auth-session"

// tests/fixtures holds the committed, anonymised recordings.
/** Rebuilds the fixture DB (no network: recorded Henrik/valorant-api files) and adds an old Riot ID alias for the redirect test. */
export default async function globalSetup() {
  const databasePath = "data/e2e.db"
  // The web server starts first and its readiness probe creates an empty data/e2e.db, which the seed refuses to overwrite; this path is e2e-only, so clear it.
  for (const suffix of ["", "-wal", "-shm"]) rmSync(databasePath + suffix, { force: true })
  await seedFixtureDatabase(databasePath)
  const { sqlite, db } = openDatabase(databasePath)
  const player = db.select().from(players).get()!
  db.insert(playerAliases).values({ riotId: "oldname#1234", puuid: player.puuid, lastSeenAt: FIXTURE_NOW - 1 }).run()
  seedSignedInUser(db, { token: "e2e-signed-in-session", email: "player@example.test", name: "E2E Player" })
  sqlite.close()
}
