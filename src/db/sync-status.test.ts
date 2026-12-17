import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { eq } from "drizzle-orm"
import { describe, expect, it, vi } from "vitest"
import { readConfigError, readConfigStatus, writeConfigStatus } from "@/config/config-status"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { squadPlayers, squads, syncJobs } from "@/db/schema"
import { chipText, formatAgo } from "@/lib/sync-chip"
import { enqueueSyncIfIdle } from "@/worker/sync"
import { getLatestJobMarker, getSquadUnresolvedRiotIds, getSyncStatus, readSyncStatusSafely } from "./sync-status"

function setup() {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  db.insert(squads).values([{ id: 1, name: "One", slug: "one", createdAt: 0 }, { id: 2, name: "Two", slug: "two", createdAt: 0 }]).run()
  db.insert(squadPlayers).values([{ squadId: 1, puuid: "p", addedAt: 0 }, { squadId: 2, puuid: "other", addedAt: 0 }]).run()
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
    expect(getSyncStatus(setup(), 1)).toEqual({ recentJobs: [], activeJob: null, lastSyncedAt: null, failedJob: null })
  })

  it("reports the running job, last successful sync and no failure", () => {
    const db = setup()
    db.insert(syncJobs).values({ kind: "sync", status: "done", createdAt: 1, finishedAt: 100 }).run()
    db.insert(syncJobs).values({ kind: "backfill", puuid: "p", status: "running", progress: { page: 2, matchesSaved: 30 }, createdAt: 2 }).run()
    const status = getSyncStatus(db, 1)
    expect(status.activeJob?.kind).toBe("backfill")
    expect(status.lastSyncedAt).toBe(100)
    expect(status.failedJob).toBeNull()
    expect(chipText(status.activeJob, status.lastSyncedAt, 0)).toBe("Backfilling · 30 saved")
  })

  it("shows the failure only while the newest finished job failed", () => {
    const db = setup()
    db.insert(syncJobs).values({ kind: "sync", status: "failed", error: "API key missing or invalid", createdAt: 1, finishedAt: 2 }).run()
    expect(getSyncStatus(db, 1).failedJob?.error).toBe("API key missing or invalid")
    db.insert(syncJobs).values({ kind: "sync", status: "done", createdAt: 3, finishedAt: 4 }).run()
    expect(getSyncStatus(db, 1).failedJob).toBeNull()
  })
})

describe("failure banner ordering", () => {
  it("uses finish time, not id: a re-queued backfill finishing later hides an older-finish failure", () => {
    const db = setup()
    db.insert(syncJobs).values({ kind: "backfill", puuid: "p", status: "done", createdAt: 1, finishedAt: 500 }).run()
    db.insert(syncJobs).values({ kind: "sync", status: "failed", error: "boom", createdAt: 2, finishedAt: 100 }).run()
    expect(getSyncStatus(db, 1).failedJob).toBeNull()
  })
})

describe("failed add_player", () => {
  it("never hides or becomes the banner failure: an older failed sync still shows", () => {
    const db = setup()
    db.insert(syncJobs).values({ kind: "sync", status: "failed", error: "boom", createdAt: 1, finishedAt: 10 }).run()
    db.insert(syncJobs).values({ kind: "add_player", puuid: "p", status: "failed", error: "not found", createdAt: 2, finishedAt: 20 }).run()
    expect(getSyncStatus(db, 1).failedJob?.kind).toBe("sync")
    db.delete(syncJobs).where(eq(syncJobs.kind, "sync")).run()
    expect(getSyncStatus(db, 1).failedJob).toBeNull()
  })
})

describe("readSyncStatusSafely", () => {
  it("returns null for an unmigrated database and a missing path", () => {
    const directory = mkdtempSync(path.join(tmpdir(), "fragdex-safe-status-"))
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    try {
      expect(readSyncStatusSafely(1, path.join(directory, "empty.db"))).toBeNull()
      expect(readSyncStatusSafely(1, path.join(directory, "missing", "x.db"))).toBeNull()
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
    const empty = getLatestJobMarker(db, 1)
    expect(getLatestJobMarker(db, 1)).toBe(empty)
    enqueueSyncIfIdle(db)
    const queued = getLatestJobMarker(db, 1)
    db.update(syncJobs).set({ status: "done", finishedAt: 5 }).run()
    const done = getLatestJobMarker(db, 1)
    expect(new Set([empty, queued, done]).size).toBe(3)
  })
})

describe("sync status is scoped to the Squad", () => {
  function twoSquads() {
    const db = setup()
    db.insert(syncJobs).values([
      { kind: "sync", squadId: 2, status: "failed", error: "other Squad sync failed", createdAt: 1, finishedAt: 10 },
      { kind: "backfill", puuid: "other", status: "running", progress: { page: 1, matchesSaved: 7 }, createdAt: 2 },
      { kind: "add_player", squadId: 2, payload: { riotId: "secret#2", region: "eu" }, status: "failed", error: "could not find secret#2", createdAt: 3, finishedAt: 11 },
    ]).run()
    return db
  }

  it("never shows another Squad's jobs, failures or active Backfill", () => {
    const status = getSyncStatus(twoSquads(), 1)
    expect(status).toEqual({ recentJobs: [], activeJob: null, lastSyncedAt: null, failedJob: null })
  })

  it("shows the Squad's own jobs, its players' Backfills and the scheduled Syncs for all", () => {
    const db = twoSquads()
    db.insert(syncJobs).values([
      { kind: "sync", squadId: 1, status: "done", createdAt: 4, finishedAt: 100 },
      { kind: "backfill", puuid: "p", status: "running", createdAt: 5 },
      { kind: "sync", status: "failed", error: "scheduled sync failed", createdAt: 6, finishedAt: 200 },
    ]).run()
    const status = getSyncStatus(db, 1)
    expect(status.recentJobs.map((job) => job.kind)).toEqual(["sync", "backfill", "sync"])
    expect(status.activeJob).toMatchObject({ kind: "backfill", puuid: "p" })
    expect(status.failedJob?.error).toBe("scheduled sync failed")
    expect(getSyncStatus(db, 2).failedJob?.error).toBe("scheduled sync failed")
  })

  it("moves the job marker only for the Squad's own jobs", () => {
    const db = twoSquads()
    const before = getLatestJobMarker(db, 1)
    db.insert(syncJobs).values({ kind: "sync", squadId: 2, status: "pending", createdAt: 20 }).run()
    db.insert(syncJobs).values({ kind: "backfill", puuid: "other", status: "pending", createdAt: 21 }).run()
    expect(getLatestJobMarker(db, 1)).toBe(before)
    expect(getLatestJobMarker(db, 2)).not.toBe(getLatestJobMarker(setup(), 2))
    db.insert(syncJobs).values({ kind: "sync", squadId: 1, status: "pending", createdAt: 22 }).run()
    expect(getLatestJobMarker(db, 1)).not.toBe(before)
  })

  it("lists only the unresolved Riot IDs this Squad tried to add", () => {
    const db = twoSquads()
    db.insert(syncJobs).values({ kind: "add_player", squadId: 1, payload: { riotId: "Mine#1", region: "eu" }, status: "failed", createdAt: 30, finishedAt: 31 }).run()
    const unresolved = ["secret#2", "mine#1", "stray#3"]
    expect(getSquadUnresolvedRiotIds(db, 1, unresolved)).toEqual(["mine#1"])
    expect(getSquadUnresolvedRiotIds(db, 2, unresolved)).toEqual(["secret#2"])
    db.insert(syncJobs).values({ kind: "add_player", squadId: 2, payload: { riotId: "mine#1", region: "eu" }, status: "pending", createdAt: 32 }).run() // Squad 2 queued the same ID, but it has not failed for them
    expect(getSquadUnresolvedRiotIds(db, 2, unresolved)).toEqual(["secret#2"])
  })
})
