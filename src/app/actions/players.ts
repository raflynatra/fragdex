"use server"

import { openDatabase } from "@/db/connection"
import { requireSquadAccessForAction } from "@/lib/squad-access"
import { queueAddPlayer, queueRemovePlayer, queueUndoRemove, type PlayerChangeResult } from "@/db/player-editor"

// Owner of the Squad only; every action re-checks (ADR-006), whatever the proxy did. The app never writes `players`; these only queue jobs for the worker (ADR 005).
async function queueJob(squadSlug: string, queue: (db: ReturnType<typeof openDatabase>["db"], squadId: number, nowMs: number) => PlayerChangeResult): Promise<PlayerChangeResult> {
  const { squadId } = await requireSquadAccessForAction(squadSlug, { role: "owner" })
  try {
    const { sqlite, db } = openDatabase()
    try {
      return queue(db, squadId, Date.now())
    } finally {
      sqlite.close()
    }
  } catch {
    return { ok: false, error: "Couldn't load this. Try again" }
  }
}

export async function addPlayer(squadSlug: string, riotId: string, region: string) {
  return queueJob(squadSlug, (db, squadId, nowMs) => queueAddPlayer(db, squadId, riotId, region, nowMs))
}
export async function removePlayer(squadSlug: string, puuid: string) {
  return queueJob(squadSlug, (db, squadId, nowMs) => queueRemovePlayer(db, squadId, puuid, nowMs))
}
export async function undoRemovePlayer(squadSlug: string, puuid: string) {
  return queueJob(squadSlug, (db, squadId, nowMs) => queueUndoRemove(db, squadId, puuid, nowMs))
}
