import { readFileSync, rmSync } from "node:fs"
import { readConfigStatus, writeConfigStatus } from "@/config/config-status"
import { type Page } from "@playwright/test"
import { expect, test } from "./fixtures"
import { eq, inArray, count } from "drizzle-orm"
import { matches, playerAliases, players, squadApiKeys, squadMembers, syncJobs } from "@/db/schema"
import {
  ADMIN_RIOT_ID, CONFIG_STATUS_PATH, REJECTED_API_KEY, createWorkerHarness, FRIEND_RIOT_ID, findJob, findPlayer, queueAddPlayer, queueRemovePlayer, readDatabase,
  RENAMED_ADMIN_RIOT_ID, resetPlayersToSeed, startFakeHenrik, UNKNOWN_RIOT_ID, type FakeHenrik,
} from "./harness"

// UF-1 (admin adds a friend) and UF-4 (removal and undo): the real worker runs against data/e2e.db with the Henrik
// URL pointed at a local stub that replays the recorded fixtures. The stub is shared; every test gets its own worker.
test.describe.configure({ mode: "serial" })

const matchPath = "/s/squad/m/0a9df152-8d6f-4f3a-8bd3-65936d63db05"
const friendCardLink = 'a[href^="/s/squad/p/Player4-1004"]'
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

test("a failed worker start shows the setup banner; a good start clears it and keeps the unresolved Riot IDs", async ({ page }) => {
  const setupBanner = page.getByText("Setup problem: Missing required environment variable: KEY_ENCRYPTION_SECRET")
  worker().start({ KEY_ENCRYPTION_SECRET: "" })
  await waitFor("startup error recorded", () => readConfigStatus(CONFIG_STATUS_PATH).error).toContain("KEY_ENCRYPTION_SECRET")
  await worker().stop()
  await page.goto("/s/squad")
  await expect(setupBanner).toBeVisible()

  writeConfigStatus({ error: readConfigStatus(CONFIG_STATUS_PATH).error, unresolvedRiotIds: [UNKNOWN_RIOT_ID], checkedAt: 1 }, CONFIG_STATUS_PATH)
  startWorker()
  await waitFor("startup error cleared", () => readConfigStatus(CONFIG_STATUS_PATH)).toEqual({ error: null, unresolvedRiotIds: [UNKNOWN_RIOT_ID] })
  await page.reload()
  await expect(page.getByText("1 Tracked Player", { exact: false }).first()).toBeVisible()
  await expect(setupBanner).toHaveCount(0)
})

test.describe("UF-1 admin adds a friend", () => {
  test("new Riot ID: Player created, Backfill runs, card appears on Home", async ({ page }) => {
    startWorker()
    await waitFor("first sync done", () => jobsAreIdle() && readDatabase((db) => db.select().from(syncJobs).all().length > 0)).toBe(true)

    await page.goto("/s/squad")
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
    await page.goto("/s/squad")
    await expect(page.getByText("1 Tracked Player", { exact: false }).first()).toBeVisible()

    // UF-1: the sync popover warns about the unresolved Riot ID, and the warning clears once a later add of it succeeds
    await page.getByRole("button", { name: /synced|queued|running|saved/ }).click()
    const warning = page.getByRole("group", { name: "Unresolved Riot IDs" })
    await expect(warning).toContainText(UNKNOWN_RIOT_ID)
    henrik.makeResolvable(UNKNOWN_RIOT_ID)
    queueAddPlayer(UNKNOWN_RIOT_ID)
    await waitFor("unresolved Riot ID cleared", () => { try { return JSON.parse(readFileSync(CONFIG_STATUS_PATH, "utf8")).unresolvedRiotIds } catch { return null } }).toEqual([])
    await page.reload()
    await page.getByRole("button", { name: /synced|queued|running|saved/ }).click()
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

    await page.goto("/s/squad/p/Player0-1000/overview") // the old Riot ID redirects, history intact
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
    await page.goto("/s/squad")
    await expect(page.locator(friendCardLink).first()).toBeVisible()

    queueRemovePlayer(henrik.friendPuuid)
    await waitFor("friend removed", () => findPlayer(henrik.friendPuuid)?.status).toBe("removed")
    expect(findPlayer(henrik.friendPuuid)?.removedAt).not.toBeNull()
    await reloadUntil(page, async () => {
      await expect(page.getByText("1 Tracked Player", { exact: false }).first()).toBeVisible({ timeout: 1_000 })
    })
    await expect(page.locator(friendCardLink)).toHaveCount(0)
    await page.goto("/s/squad/p/player4-1004/overview") // gone from the pages, not only Home (not-found page: production streams a 200, see flows.spec.ts)
    await expect(page.getByText("This page could not be found")).toBeVisible()

    henrik.clear()
    queueAddPlayer(FRIEND_RIOT_ID) // undo
    await waitFor("friend active again", () => findPlayer(henrik.friendPuuid)?.status).toBe("active")
    expect(findPlayer(henrik.friendPuuid)?.removedAt).toBeNull()
    await waitFor("jobs idle", jobsAreIdle).toBe(true)
    expect(henrik.requestsMatching("player4")).toHaveLength(0) // restored from the DB, no account lookup
    expect(henrik.requestsMatching(henrik.friendPuuid)).toHaveLength(0) // and no Backfill/Sync refetch
    await page.goto("/s/squad")
    await expect(page.locator(friendCardLink).first()).toBeVisible()
  })

  test("after the 24 h mark the player is purged; shared Matches survive for the remaining friend", async ({ page }) => {
    await startWithFriendBackfilled()
    queueRemovePlayer(henrik.friendPuuid)
    await waitFor("friend removed", () => findPlayer(henrik.friendPuuid)?.status).toBe("removed")
    await waitFor("jobs idle", jobsAreIdle).toBe(true)
    const matchCountBefore = readDatabase((db) => db.select({ total: count() }).from(matches).get()!.total)
    expect(matchCountBefore).toBeGreaterThan(0)

    // Purges are queued at worker start and every 15 min, so age removed_at past 24 h and restart the worker instead of waiting.
    await worker().stop()
    readDatabase((db) => db.update(players).set({ removedAt: Date.now() - 25 * ONE_HOUR_MS }).where(eq(players.puuid, henrik.friendPuuid)).run())
    worker().start()
    await waitFor("friend purged", () => findPlayer(henrik.friendPuuid)).toBeUndefined()
    expect(readDatabase((db) => db.select().from(playerAliases).where(eq(playerAliases.puuid, henrik.friendPuuid)).all())).toHaveLength(0)
    // Every fixture Match is shared with the admin, so none is deleted and the Match page still renders.
    expect(readDatabase((db) => db.select({ total: count() }).from(matches).get()!.total)).toBe(matchCountBefore)
    await page.goto(matchPath)
    await expect(page.getByText("Your squad in this match")).toBeVisible()
    await page.goto("/s/squad")
    await expect(page.getByText("1 Tracked Player", { exact: false }).first()).toBeVisible()
  })
})

// The same flows driven from Squad Settings (account menu -> Settings), with no file edit and no direct job insert.
test.describe("Tracked Player editor UI", () => {
  // the page also holds the route announcer and the sync banner, both role=alert
  const UI_UNKNOWN_RIOT_ID = "nobody#9999" // not UNKNOWN_RIOT_ID: an earlier test makes that one resolvable on the shared stub
  const alerts = (page: Page) => page.locator("[role=alert]:not(#__next-route-announcer__)")
  const friendRow = (page: Page) => page.getByRole("listitem").filter({ hasText: "Player4" })

  /** Clicks on server-rendered HTML are lost until React hydrates (slow in dev); the Riot ID input carries React props once it has. */
  const hydrated = (page: Page) => page.waitForFunction(() => Object.keys(document.querySelector("#riotid") ?? {}).some((key) => key.startsWith("__reactProps")))

  async function openSettingsFromAccountMenu(page: Page) {
    await page.goto("/s/squad")
    await page.getByRole("button", { name: "Account menu" }).click()
    await page.getByRole("link", { name: "Settings" }).click()
    await expect(page).toHaveURL(/\/s\/squad\/settings/)
    await expect(page.getByRole("heading", { name: "Tracked players" })).toBeVisible()
    await hydrated(page)
  }

  async function addFriendFromForm(page: Page) {
    await page.getByLabel("Riot ID").fill(FRIEND_RIOT_ID)
    await page.getByRole("button", { name: "Add player" }).click()
    await waitFor("friend created", () => findPlayer(henrik.friendPuuid)?.riotId).toBe(FRIEND_RIOT_ID)
    await waitFor("friend Backfill done", () => findJob("backfill", henrik.friendPuuid, "done")).toBeTruthy()
    await reloadUntil(page, async () => {
      await expect(friendRow(page).getByRole("link", { name: /Player4/ })).toBeVisible({ timeout: 1_000 })
    })
    await hydrated(page)
  }

  test("no admin yet: the avatar shows the User initials and its menu still offers Settings", async ({ page }) => {
    readDatabase((db) => db.update(squadMembers).set({ linkedPuuid: null }).run())
    await page.goto("/s/squad")
    const avatar = page.getByRole("button", { name: "Account menu" })
    await expect(avatar).toHaveText("EP")
    await expect(avatar).not.toHaveAttribute("title", /.+/)
    // A hover before React hydrates is lost (slow in dev, slower on cold CI); the trigger carries React props once it has.
    await avatar.evaluate((button) => new Promise<void>((resolve) => {
      const check = () => (Object.keys(button).some((key) => key.startsWith("__reactProps")) ? resolve() : requestAnimationFrame(check))
      check()
    }))
    await avatar.hover() // opens on hover too (click is covered by the other flows)
    await expect(page.getByText("No Linked Player yet")).toBeVisible()
    await expect(page.getByRole("link", { name: "View profile" })).toHaveCount(0)
    await expect(page.getByRole("link", { name: "Settings", exact: true })).toHaveAttribute("href", "/s/squad/settings")
  })

  test("UF-1: Settings -> add form rejects bad input, adds a friend, reports an unknown Riot ID", async ({ page }) => {
    startWorker()
    await waitFor("first sync done", () => jobsAreIdle() && readDatabase((db) => db.select().from(syncJobs).all().length > 0)).toBe(true)
    await openSettingsFromAccountMenu(page)
    await expect(page.getByRole("heading", { name: "Settings", exact: true })).toBeVisible()
    await expect(page.getByRole("link", { name: "Players", exact: true })).toHaveCount(0) // no Players nav item

    await page.getByRole("button", { name: "Add player" }).click()
    await expect(alerts(page)).toHaveText("Enter a Riot ID, like Name#1234.")
    await expect(page.getByLabel("Riot ID")).toBeFocused() // focus returns to the input after a validation error
    await page.getByLabel("Riot ID").fill("nope")
    await expect(alerts(page)).toHaveCount(0) // cleared on the next keystroke
    await page.getByRole("button", { name: "Add player" }).click()
    await expect(alerts(page)).toContainText("Use the format Name#Tag")
    await page.getByLabel("Riot ID").fill(ADMIN_RIOT_ID.toLowerCase())
    await page.getByRole("button", { name: "Add player" }).click()
    await expect(alerts(page)).toHaveText(`${ADMIN_RIOT_ID} is already a Tracked Player.`)
    await expect(page.getByLabel("Riot ID")).toBeFocused() // and after an error the server returned
    expect(readDatabase((db) => db.select().from(syncJobs).where(eq(syncJobs.kind, "add_player")).all())).toHaveLength(0)

    await addFriendFromForm(page)
    await expect(page.getByText("2 Tracked Players", { exact: false }).first()).toBeVisible()

    await page.getByLabel("Riot ID").fill(UI_UNKNOWN_RIOT_ID)
    await page.getByRole("button", { name: "Add player" }).click()
    await waitFor("unresolved Riot ID recorded", () => { try { return JSON.parse(readFileSync(CONFIG_STATUS_PATH, "utf8")).unresolvedRiotIds } catch { return null } }).toEqual([UI_UNKNOWN_RIOT_ID])
    await reloadUntil(page, async () => {
      await expect(alerts(page).filter({ hasText: new RegExp(`Could not find ${UI_UNKNOWN_RIOT_ID} in [A-Z]+\\. Nothing was changed\\.`) })).toBeVisible({ timeout: 1_000 })
    })
    await hydrated(page)
    await expect(alerts(page)).toHaveCount(1) // the failed add is announced once: the error row, not also the header banner
    await page.getByRole("button", { name: `Dismiss ${UI_UNKNOWN_RIOT_ID}` }).click()
    await expect(page.getByRole("button", { name: `Dismiss ${UI_UNKNOWN_RIOT_ID}` })).toHaveCount(0)
  })

  test("UF-4: the Owner removes a player in Settings, then Undo with no API call", async ({ page }) => {
    startWorker()
    await waitFor("first sync done", () => jobsAreIdle() && readDatabase((db) => db.select().from(syncJobs).all().length > 0)).toBe(true)
    await openSettingsFromAccountMenu(page)
    await addFriendFromForm(page)
    await waitFor("jobs idle", jobsAreIdle).toBe(true)

    await friendRow(page).getByRole("button", { name: /^Remove/ }).click()
    await page.getByRole("dialog").getByRole("button", { name: "Remove", exact: true }).click() // the confirm popover; Members rows also have "Remove"
    await expect(friendRow(page)).toContainText("Removed")
    await expect(friendRow(page).getByRole("button", { name: /^Undo/ })).toBeFocused()
    await waitFor("friend removed", () => findPlayer(henrik.friendPuuid)?.status).toBe("removed")
    await waitFor("jobs idle", jobsAreIdle).toBe(true)

    henrik.clear()
    await friendRow(page).getByRole("button", { name: /^Undo/ }).click()
    await waitFor("friend active again", () => findPlayer(henrik.friendPuuid)?.status).toBe("active")
    await waitFor("jobs idle", jobsAreIdle).toBe(true)
    expect(henrik.requestsMatching("player4")).toHaveLength(0) // restored from the DB, no account lookup
    await reloadUntil(page, async () => {
      await expect(friendRow(page).getByRole("link", { name: /Player4/ })).toBeVisible({ timeout: 1_000 })
    })
  })
})

test.describe("Squad API Key (ADR-007)", () => {
  const keySection = (page: Page) => page.getByRole("region", { name: "API Key" })
  const keyStatus = (page: Page) => keySection(page).getByTestId("api-key-status")
  const noKey = () => readDatabase((db) => db.delete(squadApiKeys).run())
  const hydratedKeyInput = (page: Page) => page.waitForFunction(() => Object.keys(document.querySelector("#api-key-input") ?? {}).some((key) => key.startsWith("__reactProps")))

  async function saveKey(page: Page, apiKey: string) {
    await page.goto("/s/squad/settings?tab=api-key")
    await hydratedKeyInput(page)
    await page.locator("#api-key-input").fill(apiKey)
    await keySection(page).getByRole("button", { name: /^(Save|Replace)$/ }).click()
    await expect(page.locator("#api-key-input")).toHaveValue("") // cleared after the save
  }

  test("save a key: checking, then valid; then a player is added and syncs; the key is never echoed", async ({ page }) => {
    noKey()
    await page.goto("/s/squad/settings?tab=api-key")
    await expect(page.getByRole("alert").filter({ hasText: "API Key missing" })).toBeVisible()
    await hydratedKeyInput(page)
    await keySection(page).getByRole("button", { name: "Save" }).click()
    await expect(keySection(page).getByRole("alert")).toHaveText("Enter your API Key.")
    await keySection(page).getByLabel("HenrikDev API Key").fill("secret-key-abcd")
    await keySection(page).getByRole("button", { name: "Save" }).click()
    await expect(keyStatus(page)).toHaveText("Checking…") // the worker is not running yet
    await expect(keySection(page)).toContainText("••••••••abcd")
    await expect(page.locator("body")).not.toContainText("secret-key")
    await expect(keySection(page).getByLabel("Replace API Key")).toHaveValue("")

    startWorker()
    await expect(keyStatus(page)).toHaveText("Valid", { timeout: 30_000 }) // LiveRefresh picks the finished check up
    await expect(page.getByRole("alert").filter({ hasText: "API Key missing" })).toHaveCount(0)

    await page.getByRole("link", { name: "Tracked Players" }).click()
    await page.waitForFunction(() => Object.keys(document.querySelector("#riotid") ?? {}).some((key) => key.startsWith("__reactProps")))
    await page.getByLabel("Riot ID").fill(FRIEND_RIOT_ID)
    await page.getByRole("button", { name: "Add player" }).click()
    await waitFor("friend created", () => findPlayer(henrik.friendPuuid)?.riotId).toBe(FRIEND_RIOT_ID)
    await waitFor("friend Backfill done", () => findJob("backfill", henrik.friendPuuid, "done")).toBeTruthy()
  })

  test("adding a player without a valid key shows the API Key error", async ({ page }) => {
    noKey()
    await page.goto("/s/squad/settings")
    await page.waitForFunction(() => Object.keys(document.querySelector("#riotid") ?? {}).some((key) => key.startsWith("__reactProps")))
    await page.getByLabel("Riot ID").fill(FRIEND_RIOT_ID)
    await page.getByRole("button", { name: "Add player" }).click()
    await expect(page.locator("#riotid-error")).toHaveText("add an API Key first")
    await expect(page.getByLabel("Riot ID")).toBeFocused()
  })

  test("a rejected key: invalid with the reason and the Owner banner; a Member sees only 'paused'; Remove asks first", async ({ page }) => {
    startWorker()
    await saveKey(page, REJECTED_API_KEY)
    await expect(keyStatus(page)).toContainText("Invalid", { timeout: 30_000 })
    await expect(page.getByRole("alert").filter({ hasText: "API Key rejected" }).getByRole("link", { name: "Open Settings" })).toHaveAttribute("href", "/s/squad/settings?tab=api-key")
    await expect(keySection(page)).not.toContainText(REJECTED_API_KEY)

    readDatabase((db) => db.update(squadMembers).set({ role: "member" }).run())
    await page.goto("/s/squad")
    await expect(page.getByRole("alert").filter({ hasText: "Syncs paused" })).toBeVisible()
    await expect(page.getByText("API Key rejected")).toHaveCount(0)
    readDatabase((db) => db.update(squadMembers).set({ role: "owner" }).run())

    await page.goto("/s/squad/settings?tab=api-key")
    await hydratedKeyInput(page)
    await keySection(page).getByRole("button", { name: "Remove key" }).click()
    await page.getByRole("dialog").getByRole("button", { name: "Remove", exact: true }).click()
    await expect(page.getByRole("alert").filter({ hasText: "API Key missing" })).toBeVisible()
    expect(readDatabase((db) => db.select().from(squadApiKeys).all())).toHaveLength(0)
  })
})
