import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { eq } from "drizzle-orm"
import { describe, expect, it, vi } from "vitest"
import { readConfigError, readConfigStatus, writeConfigStatus } from "@/config/config-status"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { syncJobs } from "@/db/schema"
import { chipText, formatAgo } from "@/lib/sync-chip"
import { enqueueSyncIfIdle } from "@/worker/sync"
import { getLatestJobMarker, getSyncStatus, readSyncStatusSafely } from "./sync-status"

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
    expect(chipText(status.activeJob, status.lastSyncedAt, 0)).toBe("Backfilling · 30 saved")
  })

  it("shows the failure only while the newest finished job failed", () => {
    const db = setup()
    db.insert(syncJobs).values({ kind: "sync", status: "failed", error: "API key missing or invalid", createdAt: 1, finishedAt: 2 }).run()
    expect(getSyncStatus(db).failedJob?.error).toBe("API key missing or invalid")
    db.insert(syncJobs).values({ kind: "sync", status: "done", createdAt: 3, finishedAt: 4 }).run()
    expect(getSyncStatus(db).failedJob).toBeNull()
  })
})

describe("failure banner ordering", () => {
  it("uses finish time, not id: a re-queued backfill finishing later hides an older-finish failure", () => {
    const db = setup()
    db.insert(syncJobs).values({ kind: "backfill", puuid: "p", status: "done", createdAt: 1, finishedAt: 500 }).run()
    db.insert(syncJobs).values({ kind: "sync", status: "failed", error: "boom", createdAt: 2, finishedAt: 100 }).run()
    expect(getSyncStatus(db).failedJob).toBeNull()
  })
})

describe("failed add_player", () => {
  it("never hides or becomes the banner failure: an older failed sync still shows", () => {
    const db = setup()
    db.insert(syncJobs).values({ kind: "sync", status: "failed", error: "boom", createdAt: 1, finishedAt: 10 }).run()
    db.insert(syncJobs).values({ kind: "add_player", puuid: "p", status: "failed", error: "not found", createdAt: 2, finishedAt: 20 }).run()
    expect(getSyncStatus(db).failedJob?.kind).toBe("sync")
    db.delete(syncJobs).where(eq(syncJobs.kind, "sync")).run()
    expect(getSyncStatus(db).failedJob).toBeNull()
  })
})

describe("readSyncStatusSafely", () => {
  it("returns null for an unmigrated database and a missing path", () => {
    const directory = mkdtempSync(path.join(tmpdir(), "fragdex-safe-status-"))
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    try {
      expect(readSyncStatusSafely(path.join(directory, "empty.db"))).toBeNull()
      expect(readSyncStatusSafely(path.join(directory, "missing", "x.db"))).toBeNull()
      expect(errorSpy).toHaveBeenCalledTimes(2)
    } finally {
      errorSpy.mockRestore()
      rmSync(directory, { recursive: true, force: true })
    }
  })

  it("does not throw when the rename fails", () => {
    const directory = mkdtempSync(path.join(tmpdir(), "fragdex-config-status-"))
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    try {
      mkdirSync(path.join(directory, "config-status.json")) // a directory at the target makes renameSync fail
      expect(() => writeConfigStatus({ error: null, unresolvedRiotIds: [], checkedAt: 1 }, path.join(directory, "config-status.json"))).not.toThrow()
      expect(errorSpy).toHaveBeenCalled()
    } finally {
      errorSpy.mockRestore()
      rmSync(directory, { recursive: true, force: true })
    }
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

describe("readConfigStatus", () => {
  it("lists unresolved Riot IDs, empties when cleared, and ignores malformed fields", () => {
    const directory = mkdtempSync(path.join(tmpdir(), "fragdex-config-status-"))
    const filePath = path.join(directory, "config-status.json")
    try {
      expect(readConfigStatus(filePath)).toEqual({ error: null, unresolvedRiotIds: [] })
      writeConfigStatus({ error: null, unresolvedRiotIds: ["a#1"], checkedAt: 1 }, filePath)
      expect(readConfigStatus(filePath).unresolvedRiotIds).toEqual(["a#1"])
      writeConfigStatus({ error: null, unresolvedRiotIds: [], checkedAt: 2 }, filePath)
      expect(readConfigStatus(filePath).unresolvedRiotIds).toEqual([])
      writeFileSync(filePath, JSON.stringify({ error: 5, unresolvedRiotIds: ["a#1", 7] }))
      expect(readConfigStatus(filePath)).toEqual({ error: null, unresolvedRiotIds: ["a#1"] })
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })
})

describe("getLatestJobMarker", () => {
  it("changes when a job is queued or finishes; stable otherwise", () => {
    const db = setup()
    const empty = getLatestJobMarker(db)
    expect(getLatestJobMarker(db)).toBe(empty)
    enqueueSyncIfIdle(db)
    const queued = getLatestJobMarker(db)
    db.update(syncJobs).set({ status: "done", finishedAt: 5 }).run()
    const done = getLatestJobMarker(db)
    expect(new Set([empty, queued, done]).size).toBe(3)
  })
})
