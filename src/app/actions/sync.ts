"use server"

import { openDatabase } from "@/db/connection"
import { requireUserForAction } from "@/lib/session"
import { getLatestJobMarker } from "@/db/sync-status"
import { enqueueSyncIfIdle } from "@/worker/sync"

/** Queues one sync unless a sync is already pending/running. Rejects signed-out calls (ADR-006). */
export async function requestSync(): Promise<{ queued: boolean }> {
  await requireUserForAction()
  const { sqlite, db } = openDatabase()
  try {
    return { queued: enqueueSyncIfIdle(db) }
  } finally {
    sqlite.close()
  }
}

/** Polled by the live-refresh client; changes whenever a job is queued, starts or finishes. */
export async function readLatestJobMarker(): Promise<string> {
  await requireUserForAction()
  try {
    const { sqlite, db } = openDatabase()
    try {
      return getLatestJobMarker(db)
    } finally {
      sqlite.close()
    }
  } catch {
    return "unavailable" // unmigrated/missing DB: stable value, so no refresh loop
  }
}
