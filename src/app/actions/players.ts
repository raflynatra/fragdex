"use server"

import { openDatabase } from "@/db/connection"
import { queueAddPlayer, queueRemovePlayer, queueSetAdmin, queueUndoRemove, type PlayerChangeResult } from "@/db/player-editor"

// No auth: LAN-only (ADR-2). The app never writes `players`; these only queue jobs for the worker (ADR 005).
function queueJob(queue: (db: ReturnType<typeof openDatabase>["db"], nowMs: number) => PlayerChangeResult): PlayerChangeResult {
  try {
    const { sqlite, db } = openDatabase()
    try {
      return queue(db, Date.now())
    } finally {
      sqlite.close()
    }
  } catch {
    return { ok: false, error: "Couldn't load this. Try again" }
  }
}

export async function addPlayer(riotId: string, region: string) {
  return queueJob((db, nowMs) => queueAddPlayer(db, riotId, region, nowMs))
}
export async function removePlayer(puuid: string) {
  return queueJob((db, nowMs) => queueRemovePlayer(db, puuid, nowMs))
}
export async function undoRemovePlayer(puuid: string) {
  return queueJob((db, nowMs) => queueUndoRemove(db, puuid, nowMs))
}
export async function makeAdmin(puuid: string) {
  return queueJob((db, nowMs) => queueSetAdmin(db, puuid, nowMs))
}
