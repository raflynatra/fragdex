"use server"

import { openDatabase } from "@/db/connection"
import { LEGACY_SQUAD_SLUG } from "@/db/squads"
import { requireSquadAccessForAction } from "@/lib/squad-access"
import { queueAddPlayer, queueRemovePlayer, queueSetAdmin, queueUndoRemove, type PlayerChangeResult } from "@/db/player-editor"

// Interim until #165 moves the editor into Squad Settings: only the Owner of the migrated Squad may edit. Every action re-checks (ADR-006), whatever the proxy did. The app never writes `players`; these only queue jobs for the worker (ADR 005).
async function queueJob(queue: (db: ReturnType<typeof openDatabase>["db"], nowMs: number) => PlayerChangeResult): Promise<PlayerChangeResult> {
  await requireSquadAccessForAction(LEGACY_SQUAD_SLUG, { role: "owner" })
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
