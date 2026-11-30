import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { matches, playerAliases, players } from "@/db/schema"
import type { HenrikClient } from "@/lib/henrikdev/client"
import { configStatus, reconcileConfig, startConfigReconcile } from "./reconcile"

const temporaryDirectories: string[] = []
afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

function configFile(riotIds: string[], admin = riotIds[0]) {
  return JSON.stringify({ admin, players: riotIds.map((riotId) => ({ riotId, region: "ap" })) })
}

function setup(accountsByName: Record<string, string>) {
  const directory = mkdtempSync(path.join(tmpdir(), "fragdex-config-"))
  temporaryDirectories.push(directory)
  const filePath = path.join(directory, "tracked-players.json")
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

describe("startConfigReconcile", () => {
  it("picks up an edit while running, debounces rapid saves, and retries after a failure", async () => {
    const { db, filePath, getAccount, henrik } = setup({ ana: "puuid-1", bob: "puuid-2" })
    writeFileSync(filePath, configFile(["ana#1"]))
    const stop = await startConfigReconcile(db, henrik, { filePath, debounceMs: 100, retryMs: 300 })
    expect(getAccount).toHaveBeenCalledTimes(1)
    for (let save = 0; save < 5; save++) writeFileSync(filePath, configFile(["ana#1", "bob#1"]))
    await vi.waitFor(() => expect(db.select().from(players).all()).toHaveLength(2), { timeout: 3000 })
    await new Promise((resolve) => setTimeout(resolve, 250))
    expect(getAccount).toHaveBeenCalledTimes(3) // 1 start + 2 players once, not once per save
    writeFileSync(filePath, "garbage")
    await vi.waitFor(() => expect(configStatus.error).not.toBeNull(), { timeout: 3000 })
    const callsAfterFailure = getAccount.mock.calls.length
    writeFileSync(filePath, configFile(["ana#1", "bob#1"])) // fixed while the failure is outstanding
    await vi.waitFor(() => expect(configStatus.error).toBeNull(), { timeout: 3000 })
    expect(getAccount.mock.calls.length).toBeGreaterThan(callsAfterFailure)
    stop()
  })

  it("a missing config directory does not throw and sets the failure", async () => {
    const { db, filePath, henrik } = setup({})
    const missingFilePath = path.join(path.dirname(filePath), "gone", "tracked-players.json")
    const logError = vi.spyOn(console, "error").mockImplementation(() => {})
    const stop = await startConfigReconcile(db, henrik, { filePath: missingFilePath, debounceMs: 50, retryMs: 50 })
    expect(configStatus.error).not.toBeNull()
    stop()
    logError.mockRestore()
  })

  it("overlapping triggers never run two reconciles at once", async () => {
    const { db, filePath, getAccount, henrik } = setup({})
    writeFileSync(filePath, configFile(["ghost#1"])) // stays unresolved, so the retry timer keeps firing
    let concurrentCalls = 0
    let maxConcurrentCalls = 0
    getAccount.mockImplementation(async () => {
      maxConcurrentCalls = Math.max(maxConcurrentCalls, ++concurrentCalls)
      await new Promise((resolve) => setTimeout(resolve, 150))
      concurrentCalls--
      throw new Error("account not found")
    })
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    const stop = await startConfigReconcile(db, henrik, { filePath, debounceMs: 10, retryMs: 20 })
    await new Promise((resolve) => setTimeout(resolve, 400))
    stop()
    expect(getAccount.mock.calls.length).toBeGreaterThan(1)
    expect(maxConcurrentCalls).toBe(1)
    warn.mockRestore()
  })
})
