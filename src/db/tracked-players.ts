import { eq } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { players } from "./schema"

/** PUUIDs of every active Tracked Player: the set today's pages pass to the stats queries, which never read the list themselves. */
export function getActiveTrackedPuuids(db: ReturnType<typeof openDatabase>["db"]): string[] {
  return db.select({ puuid: players.puuid }).from(players).where(eq(players.status, "active")).all().map((row) => row.puuid)
}
