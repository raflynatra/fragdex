import { eq } from "drizzle-orm"
import { gunzipSync, gzipSync } from "node:zlib"
import type { openDatabase } from "@/db/connection"
import { rawMatches } from "@/db/schema"

export type Database = ReturnType<typeof openDatabase>["db"]

/** Stores a Match's full HenrikDev JSON gzipped (ADR-4); a re-fetch replaces the blob. */
export function storeRawMatch(db: Database, matchId: string, rawMatch: unknown, fetchedAt: number = Date.now()) {
  const jsonGzip = gzipSync(JSON.stringify(rawMatch))
  db.insert(rawMatches)
    .values({ matchId, apiVersion: "v4", fetchedAt, jsonGzip })
    .onConflictDoUpdate({ target: rawMatches.matchId, set: { fetchedAt, jsonGzip } })
    .run()
}

export function readRawMatch(db: Database, matchId: string): unknown {
  const row = db.select().from(rawMatches).where(eq(rawMatches.matchId, matchId)).get()
  if (!row) throw new Error(`No raw Match ${matchId}`)
  return JSON.parse(gunzipSync(row.jsonGzip).toString("utf8"))
}
