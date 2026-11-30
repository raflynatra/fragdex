import { sql } from "drizzle-orm"
import { matches, rawMatches } from "@/db/schema"
import { normalizeMatch } from "./normalize"
import type { Database } from "./raw-store"

/**
 * Regenerates every derived table from stored raw Matches (ADR-4); no API calls. Matches that
 * fail to parse are reported, not fatal. The kills id sequence is reset so reruns give identical rows.
 */
export function rebuildAll(db: Database) {
  db.delete(matches).run() // children cascade
  db.run(sql`DELETE FROM sqlite_sequence WHERE name = 'kills'`)
  const matchIds = db.select({ matchId: rawMatches.matchId }).from(rawMatches).orderBy(rawMatches.matchId).all()
  const failed: { matchId: string; error: unknown }[] = []
  let derived = 0
  for (const { matchId } of matchIds) {
    try {
      if (normalizeMatch(db, matchId).derived) derived++
    } catch (error) {
      failed.push({ matchId, error })
    }
  }
  return { total: matchIds.length, derived, failed }
}
