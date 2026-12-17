"use server"

import { openDatabase } from "@/db/connection"
import { requireSquadAccessForAction } from "@/lib/squad-access"
import { getLatestJobMarker } from "@/db/sync-status"
import { enqueueSyncIfIdle } from "@/worker/sync"

/** Queues one Sync for the Squad's players unless that Squad already has one pending/running. Any Member may; others are rejected (ADR-006/007). */
export async function requestSync(squadSlug: string): Promise<{ queued: boolean }> {
  const { squadId } = await requireSquadAccessForAction(squadSlug)
  const { sqlite, db } = openDatabase()
  try {
    return { queued: enqueueSyncIfIdle(db, Date.now, squadId) }
  } finally {
    sqlite.close()
  }
}

/** Polled by the live-refresh client; changes whenever a job is queued, starts or finishes. */
export async function readLatestJobMarker(squadSlug: string): Promise<string> {
  const { squadId } = await requireSquadAccessForAction(squadSlug)
  try {
    const { sqlite, db } = openDatabase()
    try {
      return getLatestJobMarker(db, squadId)
    } finally {
      sqlite.close()
    }
  } catch {
    return "unavailable" // unmigrated/missing DB: stable value, so no refresh loop
  }
}
