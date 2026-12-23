import { and, inArray, isNotNull } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { players } from "./schema"

/** The small player card picture of each player that has one, by PUUID. Players without one are absent: callers show the main agent. */
export function getPlayerCardUrls(db: ReturnType<typeof openDatabase>["db"], puuids: string[]): Map<string, string> {
  const rows = db.select({ puuid: players.puuid, cardId: players.cardId }).from(players).where(and(inArray(players.puuid, puuids), isNotNull(players.cardId))).all()
  return new Map(rows.map((row) => [row.puuid, `https://media.valorant-api.com/playercards/${row.cardId}/smallart.png`]))
}
