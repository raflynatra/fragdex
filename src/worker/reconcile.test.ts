import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { eq } from "drizzle-orm"
import { afterEach, describe, expect, it, vi } from "vitest"
import { readConfigError } from "@/config/config-status"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { HenrikMissingApiKeyError } from "@/lib/henrikdev/errors"
import { matches, playerAliases, players, syncJobs } from "@/db/schema"
import type { HenrikClient } from "@/lib/henrikdev/client"
import { configStatus, importTrackedPlayersIfEmpty, reconcileConfig } from "./reconcile"

const temporaryDirectories: string[] = []
afterEach(() => {
  vi.unstubAllEnvs()
  for (const directory of temporaryDirectories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

function configFile(riotIds: string[], admin = riotIds[0]) {
  return JSON.stringify({ admin, players: riotIds.map((riotId) => ({ riotId, region: "ap" })) })
}

function setup(accountsByName: Record<string, string>) {
  const directory = mkdtempSync(path.join(tmpdir(), "fragdex-config-"))
  temporaryDirectories.push(directory)
  const filePath = path.join(directory, "tracked-players.json")
  vi.stubEnv("FRAGDEX_CONFIG_STATUS_PATH", path.join(directory, "config-status.json")) // never write the real data/ file
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  const getAccount = vi.fn(async (name: string) => {
    if (!(name in accountsByName)) throw new Error("account not found")
    return { puuid: accountsByName[name], region: "ap", name, tag: "1" }
  })
  return { db, filePath, getAccount, henrik: { getAccount } as unknown as HenrikClient }
}

describe("reconcileConfig", () => {
  it("a rename keeps the player row and records the old name as an alias", async () => {
    const { db, filePath, henrik } = setup({ old: "puuid-1", renamed: "puuid-1" })
    writeFileSync(filePath, configFile(["old#1"]))
    await reconcileConfig(db, henrik, filePath)
    db.insert(matches).values({ matchId: "m1", queueId: "competitive", startedAt: 1, roundsPlayed: 1 }).run()
    writeFileSync(filePath, configFile(["renamed#1"]))
    expect(await reconcileConfig(db, henrik, filePath)).toBe(true)
    expect(db.select().from(players).all()).toMatchObject([{ puuid: "puuid-1", riotId: "renamed#1" }])
    expect(db.select().from(playerAliases).all().map((alias) => alias.riotId).sort()).toEqual(["old#1", "renamed#1"])
    expect(db.select().from(matches).all()).toHaveLength(1)
  })

  it("a malformed file keeps the previous list, sets the failure and clears it on the next good file", async () => {
    const { db, filePath, henrik } = setup({ ana: "puuid-1" })
    writeFileSync(filePath, configFile(["ana#1"]))
    await reconcileConfig(db, henrik, filePath)
    writeFileSync(filePath, "{ not json")
    expect(await reconcileConfig(db, henrik, filePath)).toBe(false)
    expect(configStatus.error).toContain("tracked-players.json")
    expect(db.select().from(players).all()).toHaveLength(1)
    writeFileSync(filePath, configFile(["ana#1"]))
    await reconcileConfig(db, henrik, filePath)
    expect(configStatus.error).toBeNull()
  })

  it("an unresolvable Riot ID keeps the known player, is reported, and does not stop the others", async () => {
    const { db, filePath, henrik } = setup({ ana: "puuid-1", bob: "puuid-2" })
    writeFileSync(filePath, configFile(["ana#1", "bob#1"]))
    await reconcileConfig(db, henrik, filePath)
    writeFileSync(filePath, configFile(["ghost#1", "bob#1"], "bob#1"))
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    await reconcileConfig(db, henrik, filePath)
    expect(warn).toHaveBeenCalled()
    expect(configStatus.unresolvedRiotIds).toEqual(["ghost#1"])
    expect(db.select().from(players).all().map((player) => [player.riotId, player.status])).toEqual([["ana#1", "active"], ["bob#1", "active"]])
    warn.mockRestore()
  })
})

describe("config status file", () => {
  function setupStatusFile(accountsByName: Record<string, string>) {
    const context = setup(accountsByName)
    return { ...context, statusPath: path.join(path.dirname(context.filePath), "config-status.json") }
  }

  it("is written after a failure and cleared after a good check", async () => {
    const { db, filePath, henrik, statusPath } = setupStatusFile({ ana: "puuid-1" })
    const logError = vi.spyOn(console, "error").mockImplementation(() => {})
    writeFileSync(filePath, "{ not json")
    await reconcileConfig(db, henrik, filePath)
    expect(readConfigError(statusPath)).toContain("tracked-players.json")
    writeFileSync(filePath, configFile(["ana#1"]))
    await reconcileConfig(db, henrik, filePath)
    expect(readConfigError(statusPath)).toBeNull()
    expect(JSON.parse(readFileSync(statusPath, "utf8"))).toMatchObject({ error: null, unresolvedRiotIds: [] })
    logError.mockRestore()
  })

  it("a missing file on an empty database is not an error; the import stays done", async () => {
    const { db, filePath, henrik, statusPath } = setupStatusFile({})
    writeFileSync(statusPath, JSON.stringify({ error: "stale", unresolvedRiotIds: [], checkedAt: 1 }))
    expect(await importTrackedPlayersIfEmpty(db, henrik, filePath)).toBe(true)
    expect(readConfigError(statusPath)).toBeNull() // a stale failure is cleared
  })

  it("a missing API key sets the error, even though no player could be registered", async () => {
    const { db, filePath, getAccount, henrik, statusPath } = setupStatusFile({})
    getAccount.mockRejectedValue(new HenrikMissingApiKeyError())
    const logError = vi.spyOn(console, "error").mockImplementation(() => {})
    writeFileSync(filePath, configFile(["ana#1"]))
    expect(await reconcileConfig(db, henrik, filePath)).toBe(false)
    expect(readConfigError(statusPath)).toBe("HENRIKDEV_API_KEY is not set. Add it to .env.local and restart the worker.")
    getAccount.mockResolvedValue({ puuid: "puuid-1", region: "ap", name: "ana", tag: "1" })
    await reconcileConfig(db, henrik, filePath)
    expect(readConfigError(statusPath)).toBeNull()
    logError.mockRestore()
  })

  it("does not set the error when every listed player is unresolved but one is already registered", async () => {
    const { db, filePath, henrik, statusPath } = setupStatusFile({ ana: "puuid-1" })
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    writeFileSync(filePath, configFile(["ana#1"]))
    await reconcileConfig(db, henrik, filePath)
    writeFileSync(filePath, configFile(["ghost#1", "phantom#1"]))
    expect(await reconcileConfig(db, henrik, filePath)).toBe(true)
    expect(readConfigError(statusPath)).toBeNull()
    expect(JSON.parse(readFileSync(statusPath, "utf8")).unresolvedRiotIds).toEqual(["ghost#1", "phantom#1"])
    warn.mockRestore()
  })

  it("sets the error when no player resolves on a fresh database, but not when only some do not", async () => {
    const { db, filePath, henrik, statusPath } = setupStatusFile({ ana: "puuid-1" })
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    const logError = vi.spyOn(console, "error").mockImplementation(() => {})
    writeFileSync(filePath, configFile(["ghost#1", "phantom#1"]))
    await reconcileConfig(db, henrik, filePath)
    expect(readConfigError(statusPath)).toBe("no Tracked Player could be resolved")
    writeFileSync(filePath, configFile(["ana#1", "ghost#1"]))
    await reconcileConfig(db, henrik, filePath)
    expect(readConfigError(statusPath)).toBeNull()
    expect(JSON.parse(readFileSync(statusPath, "utf8")).unresolvedRiotIds).toEqual(["ghost#1"])
    warn.mockRestore()
    logError.mockRestore()
  })
})


describe("importTrackedPlayersIfEmpty", () => {
  it("imports the file once into an empty database, then ignores later edits", async () => {
    const { db, filePath, getAccount, henrik } = setup({ ana: "puuid-1", bob: "puuid-2" })
    writeFileSync(filePath, configFile(["ana#1", "bob#1"], "bob#1"))
    expect(await importTrackedPlayersIfEmpty(db, henrik, filePath)).toBe(true)
    expect(db.select().from(players).all().map((player) => [player.riotId, player.isAdmin, player.status])).toEqual([["ana#1", false, "active"], ["bob#1", true, "active"]])
    expect(db.select().from(syncJobs).where(eq(syncJobs.kind, "backfill")).all()).toHaveLength(2)
    writeFileSync(filePath, configFile(["ana#1"]))
    getAccount.mockClear()
    expect(await importTrackedPlayersIfEmpty(db, henrik, filePath)).toBe(true)
    expect(getAccount).not.toHaveBeenCalled()
    expect(db.select().from(players).all().map((player) => player.status)).toEqual(["active", "active"]) // the file no longer removes anyone
  })

  it("does not import when the database already has players, even removed ones", async () => {
    const { db, filePath, getAccount, henrik } = setup({ ana: "puuid-1" })
    db.insert(players).values({ puuid: "puuid-9", riotId: "old#1", region: "ap", status: "removed", removedAt: 1 }).run()
    writeFileSync(filePath, configFile(["ana#1"]))
    expect(await importTrackedPlayersIfEmpty(db, henrik, filePath)).toBe(true)
    expect(getAccount).not.toHaveBeenCalled()
    expect(db.select().from(players).all()).toHaveLength(1)
  })

  it("stays retryable while nothing resolved or the file is invalid", async () => {
    const { db, filePath, henrik } = setup({})
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    const logError = vi.spyOn(console, "error").mockImplementation(() => {})
    writeFileSync(filePath, configFile(["ghost#1"]))
    expect(await importTrackedPlayersIfEmpty(db, henrik, filePath)).toBe(false)
    writeFileSync(filePath, "{ not json")
    expect(await importTrackedPlayersIfEmpty(db, henrik, filePath)).toBe(false)
    expect(db.select().from(players).all()).toHaveLength(0)
    warn.mockRestore()
    logError.mockRestore()
  })
})

describe("importTrackedPlayersIfEmpty with players present", () => {
  it("clears a stale error banner", async () => {
    const { db, filePath, henrik } = setup({ ana: "puuid-1" })
    writeFileSync(filePath, configFile(["ana#1"]))
    await reconcileConfig(db, henrik, filePath)
    configStatus.error = "tracked-players.json is invalid"
    expect(await importTrackedPlayersIfEmpty(db, henrik, filePath)).toBe(true)
    expect(configStatus.error).toBeNull()
    expect(readConfigError()).toBeNull()
  })
})
