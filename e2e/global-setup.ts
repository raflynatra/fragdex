import { rmSync } from "node:fs"
import { eq } from "drizzle-orm"
import { openDatabase } from "@/db/connection"
import { playerAliases, players, squadApiKeys, squadMembers, squads, syncJobs } from "@/db/schema"
import { saveSquadApiKey } from "@/db/squad-api-keys"
import { FIXTURE_NOW, seedFixtureDatabase } from "@/worker/seed-fixtures"
import { E2E_KEY_ENCRYPTION_SECRET } from "./auth-env"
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
  const userId = seedSignedInUser(db, { token: "e2e-signed-in-session", email: "player@example.test", name: "E2E Player" })
  // Owner of the migrated Squad "squad" (the seed already migrated the player into it), linked to the fixture player.
  const squad = db.select().from(squads).get()!
  db.update(squads).set({ ownerUserId: userId }).run()
  db.insert(squadMembers).values({ squadId: squad.id, userId, role: "owner", linkedPuuid: player.puuid, joinedAt: FIXTURE_NOW }).run()
  // A valid API Key for the Squad (the stub accepts any key), so syncing and adding players work as before.
  saveSquadApiKey(db, squad.id, "e2e-stub-key", E2E_KEY_ENCRYPTION_SECRET, FIXTURE_NOW)
  db.update(squadApiKeys).set({ status: "valid", checkedAt: FIXTURE_NOW }).run()
  db.delete(syncJobs).where(eq(syncJobs.kind, "verify_key")).run()
  sqlite.close()
}
