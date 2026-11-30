import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { readConfigError, writeConfigStatus } from "@/config/config-status"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { syncJobs } from "@/db/schema"
import { chipText, formatAgo } from "@/lib/sync-chip"
import { enqueueSyncIfIdle } from "@/worker/sync"
import { getSyncStatus } from "./sync-status"

function setup() {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  return db
}

describe("Sync now enqueue", () => {
  it("queues once, then reports not queued while pending or running", () => {
    const db = setup()
    expect(enqueueSyncIfIdle(db)).toBe(true)
    expect(enqueueSyncIfIdle(db)).toBe(false)
    db.update(syncJobs).set({ status: "running" }).run()
    expect(enqueueSyncIfIdle(db)).toBe(false)
    db.update(syncJobs).set({ status: "done", finishedAt: 1 }).run()
    expect(enqueueSyncIfIdle(db)).toBe(true)
  })
})

describe("getSyncStatus", () => {
  it("is empty on a fresh database", () => {
    expect(getSyncStatus(setup())).toEqual({ recentJobs: [], activeJob: null, lastSyncedAt: null, failedJob: null })
  })

  it("reports the running job, last successful sync and no failure", () => {
    const db = setup()
    db.insert(syncJobs).values({ kind: "sync", status: "done", createdAt: 1, finishedAt: 100 }).run()
    db.insert(syncJobs).values({ kind: "backfill", puuid: "p", status: "running", progress: { page: 2, matchesSaved: 30 }, createdAt: 2 }).run()
    const status = getSyncStatus(db)
    expect(status.activeJob?.kind).toBe("backfill")
    expect(status.lastSyncedAt).toBe(100)
    expect(status.failedJob).toBeNull()
    expect(chipText(status.activeJob, status.lastSyncedAt, 0)).toBe("Backfill · 30 saved")
  })

  it("shows the failure only while the newest finished job failed", () => {
    const db = setup()
    db.insert(syncJobs).values({ kind: "sync", status: "failed", error: "API key missing or invalid", createdAt: 1, finishedAt: 2 }).run()
    expect(getSyncStatus(db).failedJob?.error).toBe("API key missing or invalid")
    db.insert(syncJobs).values({ kind: "sync", status: "done", createdAt: 3, finishedAt: 4 }).run()
    expect(getSyncStatus(db).failedJob).toBeNull()
  })
})

describe("chip text", () => {
  it("formats idle ages", () => {
    expect(formatAgo(0, 30_000)).toBe("just now")
    expect(formatAgo(0, 5 * 60_000)).toBe("5m ago")
    expect(formatAgo(0, 3 * 3_600_000)).toBe("3h ago")
    expect(chipText(null, null, 0)).toBe("not synced yet")
    expect(chipText(null, 0, 12 * 60_000)).toBe("synced 12m ago")
  })
})

describe("config status file", () => {
  it("reads null when missing, the error when written", () => {
    const directory = mkdtempSync(path.join(tmpdir(), "fragdex-config-status-"))
    const filePath = path.join(directory, "nested", "config-status.json")
    try {
      expect(readConfigError(filePath)).toBeNull()
      writeConfigStatus({ error: "bad json", unresolvedRiotIds: [], checkedAt: 1 }, filePath)
      expect(readConfigError(filePath)).toBe("bad json")
      writeConfigStatus({ error: null, unresolvedRiotIds: ["a#1"], checkedAt: 2 }, filePath)
      expect(readConfigError(filePath)).toBeNull()
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })
})
