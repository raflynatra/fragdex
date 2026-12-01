"use server"

import { openDatabase } from "@/db/connection"
import { enqueueSyncIfIdle } from "@/worker/sync"

/** Queues one sync unless a sync is already pending/running. No auth: LAN-only (ADR-2). */
export async function requestSync(): Promise<{ queued: boolean }> {
  const { sqlite, db } = openDatabase()
  try {
    return { queued: enqueueSyncIfIdle(db) }
  } finally {
    sqlite.close()
  }
}
