import { readFileSync, rmSync } from "node:fs"
import { expect, test, type Page } from "@playwright/test"
import { eq, inArray, count } from "drizzle-orm"
import { matches, playerAliases, players, syncJobs } from "@/db/schema"
import {
  ADMIN_RIOT_ID, CONFIG_STATUS_PATH, createWorkerHarness, FRIEND_RIOT_ID, findJob, findPlayer, queueAddPlayer, queueRemovePlayer, readDatabase,
  RENAMED_ADMIN_RIOT_ID, resetPlayersToSeed, startFakeHenrik, UNKNOWN_RIOT_ID, type FakeHenrik,
} from "./harness"

// UF-1 (admin adds a friend) and UF-4 (removal and undo): the real worker runs against data/e2e.db with the Henrik
// URL pointed at a local stub that replays the recorded fixtures. The stub is shared; every test gets its own worker.
test.describe.configure({ mode: "serial" })

const matchPath = "/m/0a9df152-8d6f-4f3a-8bd3-65936d63db05"
const friendCardLink = 'a[href^="/p/Player4-1004"]'
const ONE_HOUR_MS = 60 * 60_000

let henrik: FakeHenrik
const worker = () => workerHarness
let workerHarness: ReturnType<typeof createWorkerHarness>

test.beforeAll(async () => {
  henrik = await startFakeHenrik()
  workerHarness = createWorkerHarness(henrik.baseUrl)
})

test.afterAll(async () => {
  await workerHarness.stop()
  await henrik.stop()
  workerHarness.dispose()
})

test.beforeEach(() => {
  resetPlayersToSeed()
  rmSync(CONFIG_STATUS_PATH, { force: true })
  henrik.clear()
})

test.afterEach(async () => {
  const output = worker().getOutput()
  await worker().stop() // never leave a worker behind, and release the DB before the reset
  resetPlayersToSeed()
  rmSync(CONFIG_STATUS_PATH, { force: true })
  if (test.info().status !== test.info().expectedStatus) console.log("[worker output]\n" + output)
})

const waitFor = (description: string, condition: () => unknown) => expect.poll(condition, { message: description, timeout: 30_000, intervals: [250] })

/** No job is queued or running, so nothing is about to call the stub. */
const jobsAreIdle = () => readDatabase((db) => db.select().from(syncJobs).where(inArray(syncJobs.status, ["pending", "running"])).all().length === 0)

/** The seeded DB already holds the admin, so the worker ignores the config file; every later change is a queued job. */
const startWorker = () => worker().start()

/** Re-reads the page until `check` passes (the worker writes the DB behind the page; no wait for the 10 s live refresh). */
async function reloadUntil(page: Page, check: () => Promise<void>) {
  await expect(async () => {
    await page.reload()
    await check()
  }).toPass({ timeout: 30_000, intervals: [500] })
}

test.describe("UF-1 admin adds a friend", () => {
  test("new Riot ID: Player created, Backfill runs, card appears on Home", async ({ page }) => {
    startWorker()
    await waitFor("first sync done", () => jobsAreIdle() && readDatabase((db) => db.select().from(syncJobs).all().length > 0)).toBe(true)

    await page.goto("/")
    await expect(page.getByText("1 Tracked Player", { exact: false }).first()).toBeVisible()
    await expect(page.locator(friendCardLink)).toHaveCount(0)

    queueAddPlayer(FRIEND_RIOT_ID)
    await waitFor("friend created", () => findPlayer(henrik.friendPuuid)?.riotId).toBe(FRIEND_RIOT_ID)
    await waitFor("friend Backfill done", () => findJob("backfill", henrik.friendPuuid, "done")).toBeTruthy()
    expect(findPlayer(henrik.friendPuuid)?.backfillDoneAt).not.toBeNull()

    await reloadUntil(page, async () => {
      await expect(page.locator(friendCardLink).first()).toBeVisible({ timeout: 1_000 })
    })
    await expect(page.getByText("2 Tracked Players", { exact: false }).first()).toBeVisible()
    // The sync chip popover lists the Backfill job.
    await page.getByRole("button", { name: /synced|queued|running|saved/ }).click()
    await expect(page.getByRole("listitem").filter({ hasText: "Backfill" }).filter({ hasText: "done" })).toBeVisible()
  })

  test("unresolvable Riot ID: nothing changes", async ({ page }) => {
    startWorker()
    await waitFor("first sync done", () => jobsAreIdle() && readDatabase((db) => db.select().from(syncJobs).all().length > 0)).toBe(true)
    queueAddPlayer(UNKNOWN_RIOT_ID)
    await waitFor("unresolved Riot ID recorded", () => { try { return JSON.parse(readFileSync(CONFIG_STATUS_PATH, "utf8")).unresolvedRiotIds } catch { return null } })
      .toEqual([UNKNOWN_RIOT_ID])
    expect(henrik.requestsMatching("ghost")).toHaveLength(1)
    const { playerCount, aliasCount } = readDatabase((db) => ({
      playerCount: db.select({ total: count() }).from(players).get()!.total,
      aliasCount: db.select({ total: count() }).from(playerAliases).where(eq(playerAliases.riotId, UNKNOWN_RIOT_ID)).get()!.total,
    }))
    expect({ playerCount, aliasCount }).toEqual({ playerCount: 1, aliasCount: 0 })
    expect(readDatabase((db) => db.select().from(players).get()?.status)).toBe("active") // an unresolved entry never removes anyone
    await page.goto("/")
    await expect(page.getByText("1 Tracked Player", { exact: false }).first()).toBeVisible()

    // UF-1: the sync popover warns about the unresolved Riot ID, and the warning clears once a later add of it succeeds
    await page.getByRole("button", { name: /synced|not synced/ }).click()
    const warning = page.getByRole("group", { name: "Unresolved Riot IDs" })
    await expect(warning).toContainText(UNKNOWN_RIOT_ID)
    henrik.makeResolvable(UNKNOWN_RIOT_ID)
    queueAddPlayer(UNKNOWN_RIOT_ID)
    await waitFor("unresolved Riot ID cleared", () => { try { return JSON.parse(readFileSync(CONFIG_STATUS_PATH, "utf8")).unresolvedRiotIds } catch { return null } }).toEqual([])
    await page.reload()
    await page.getByRole("button", { name: /synced|not synced/ }).click()
    await expect(page.getByText("Recent jobs")).toBeVisible()
    await expect(warning).toHaveCount(0)
  })

  test("known PUUID under a new Riot ID: rename keeps history and the old alias", async ({ page }) => {
    const adminPuuid = readDatabase((db) => db.select().from(players).get()!.puuid)
    startWorker()
    queueAddPlayer(RENAMED_ADMIN_RIOT_ID)
    await waitFor("player renamed", () => findPlayer(adminPuuid)?.riotId).toBe(RENAMED_ADMIN_RIOT_ID)
    const aliasRiotIds = readDatabase((db) => db.select().from(playerAliases).where(eq(playerAliases.puuid, adminPuuid)).all().map((alias) => alias.riotId))
    expect(aliasRiotIds).toEqual(expect.arrayContaining([ADMIN_RIOT_ID.toLowerCase(), RENAMED_ADMIN_RIOT_ID.toLowerCase()]))
    expect(readDatabase((db) => db.select({ total: count() }).from(players).get()!.total)).toBe(1) // no second player, no Backfill queued
    expect(readDatabase((db) => db.select().from(syncJobs).where(eq(syncJobs.kind, "backfill")).all())).toHaveLength(0)

    await page.goto("/p/Player0-1000/overview") // the old Riot ID redirects, history intact
    await expect(page).toHaveURL(/\/p\/Renamed0-1000\/overview/)
    await expect(page.getByRole("heading", { name: RENAMED_ADMIN_RIOT_ID })).toBeVisible()
    await expect(page.getByText("7 Matches").first()).toBeVisible()
  })
})

test.describe("UF-4 player removal and undo", () => {
  /** Worker running with the admin and the friend, friend Backfill finished and nothing else queued. */
  async function startWithFriendBackfilled() {
    startWorker()
    queueAddPlayer(FRIEND_RIOT_ID)
    await waitFor("friend Backfill done", () => findJob("backfill", henrik.friendPuuid, "done")).toBeTruthy()
    await waitFor("jobs idle", jobsAreIdle).toBe(true)
  }

  test("remove -> hidden at once; re-add within 24 h -> active again with no API call", async ({ page }) => {
    await startWithFriendBackfilled()
    await page.goto("/")
    await expect(page.locator(friendCardLink).first()).toBeVisible()

    queueRemovePlayer(henrik.friendPuuid)
    await waitFor("friend removed", () => findPlayer(henrik.friendPuuid)?.status).toBe("removed")
    expect(findPlayer(henrik.friendPuuid)?.removedAt).not.toBeNull()
    await reloadUntil(page, async () => {
      await expect(page.getByText("1 Tracked Player", { exact: false }).first()).toBeVisible({ timeout: 1_000 })
    })
    await expect(page.locator(friendCardLink)).toHaveCount(0)
    expect((await page.goto("/p/player4-1004/overview"))?.status()).toBe(404) // gone from the pages, not only Home

    henrik.clear()
    queueAddPlayer(FRIEND_RIOT_ID) // undo
    await waitFor("friend active again", () => findPlayer(henrik.friendPuuid)?.status).toBe("active")
    expect(findPlayer(henrik.friendPuuid)?.removedAt).toBeNull()
    await waitFor("jobs idle", jobsAreIdle).toBe(true)
    expect(henrik.requestsMatching("player4")).toHaveLength(0) // restored from the DB, no account lookup
    expect(henrik.requestsMatching(henrik.friendPuuid)).toHaveLength(0) // and no Backfill/Sync refetch
    await page.goto("/")
    await expect(page.locator(friendCardLink).first()).toBeVisible()
  })

  test("after the 24 h mark the player is purged; shared Matches survive for the remaining friend", async ({ page }) => {
    await startWithFriendBackfilled()
    queueRemovePlayer(henrik.friendPuuid)
    await waitFor("friend removed", () => findPlayer(henrik.friendPuuid)?.status).toBe("removed")
    await waitFor("jobs idle", jobsAreIdle).toBe(true)
    const matchCountBefore = readDatabase((db) => db.select({ total: count() }).from(matches).get()!.total)
    expect(matchCountBefore).toBeGreaterThan(0)

    // Purges are queued at worker start and every 30 min, so age removed_at past 24 h and restart the worker instead of waiting.
    await worker().stop()
    readDatabase((db) => db.update(players).set({ removedAt: Date.now() - 25 * ONE_HOUR_MS }).where(eq(players.puuid, henrik.friendPuuid)).run())
    worker().start()
    await waitFor("friend purged", () => findPlayer(henrik.friendPuuid)).toBeUndefined()
    expect(readDatabase((db) => db.select().from(playerAliases).where(eq(playerAliases.puuid, henrik.friendPuuid)).all())).toHaveLength(0)
    // Every fixture Match is shared with the admin, so none is deleted and the Match page still renders.
    expect(readDatabase((db) => db.select({ total: count() }).from(matches).get()!.total)).toBe(matchCountBefore)
    await page.goto(matchPath)
    await expect(page.getByText("Your squad in this match")).toBeVisible()
    await page.goto("/")
    await expect(page.getByText("1 Tracked Player", { exact: false }).first()).toBeVisible()
  })
})
