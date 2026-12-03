// Builds the fixture database for dev and E2E from tests/fixtures (see src/worker/seed-fixtures.ts).
// Usage: npm run db:seed [-- <db path>]   (path: argument, else FRAGDEX_DB_PATH, else data/fragdex.fixture.db)
import { DEFAULT_FIXTURE_DB_PATH, seedFixtureDatabase } from "@/worker/seed-fixtures"

const databasePath = process.argv[2] ?? process.env.FRAGDEX_DB_PATH ?? DEFAULT_FIXTURE_DB_PATH
seedFixtureDatabase(databasePath)
  .then((result) => console.log(`[seed] ${databasePath}:`, result))
  .catch((error) => {
    console.error("[seed] failed:", error instanceof Error ? error.message : error)
    process.exit(1)
  })
