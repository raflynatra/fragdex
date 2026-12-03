import { mkdirSync } from "node:fs"
import path from "node:path"
import Database from "better-sqlite3"
import { drizzle } from "drizzle-orm/better-sqlite3"
import { migrate } from "drizzle-orm/better-sqlite3/migrator"
import * as schema from "./schema"

const migrationsFolder = "drizzle"

/** Opens a SQLite database (file path or ":memory:") with WAL, busy_timeout 5000 and foreign keys on. */
export function openDatabase(
  databasePath: string = process.env.FRAGDEX_DB_PATH ?? "data/fragdex.db",
) {
  // better-sqlite3 does not create missing folders; skip in-memory/temp ("", ":memory:") and file: URIs
  if (databasePath !== "" && databasePath !== ":memory:" && !databasePath.startsWith("file:")) {
    mkdirSync(path.dirname(databasePath), { recursive: true })
  }
  const sqlite = new Database(databasePath)
  sqlite.pragma("journal_mode = WAL") // in-memory databases stay "memory"; WAL does not apply
  sqlite.pragma("busy_timeout = 5000")
  sqlite.pragma("foreign_keys = ON")
  return { sqlite, db: drizzle(sqlite, { schema }) }
}

export function migrateDatabase(db: ReturnType<typeof openDatabase>["db"]) {
  migrate(db, { migrationsFolder })
}
