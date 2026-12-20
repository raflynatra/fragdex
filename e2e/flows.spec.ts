import { expect, test } from "./fixtures"
import { gt } from "drizzle-orm"
import { openDatabase } from "@/db/connection"
import { syncJobs } from "@/db/schema"

// LiveRefresh records its baseline job marker on its first poll (a server action, after hydration). A job inserted before
// that poll is folded into the baseline and never triggers a refresh, so wait for it; dev compiles make hydration slow.
// (StrictMode polls twice in dev, once in production; LiveRefresh keeps the first answer as the baseline, which is the one awaited here.)
const isBaselinePoll = (response: import("@playwright/test").Response) => response.request().method() === "POST" && "next-action" in response.request().headers()

// UF-1 and UF-4 need the worker plus the fake-Henrik harness: see worker-flows.spec.ts.

const profilePath = "/s/squad/p/Player0-1000"
const matchPath = "/s/squad/m/0a9df152-8d6f-4f3a-8bd3-65936d63db05"

test("pages are styled by Tailwind", async ({ page }) => {
  test.skip(!process.env.E2E_PRODUCTION, "the default local run is webpack dev, which has no Tailwind pipeline")
  await page.goto("/s/squad")
  await expect(page.locator("header").first()).toHaveCSS("position", "sticky")
})

test.describe("narrow header", () => {
  for (const width of [375, 390, 768]) {
    test(`admin avatar stays reachable at ${width}px with no horizontal scroll`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 })
      await page.goto("/s/squad")
      const adminButton = page.getByRole("button", { name: "Account menu" })
      await expect(adminButton).toBeVisible()
      const box = (await adminButton.boundingBox())!
      expect(box.x + box.width).toBeLessThanOrEqual(width)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      await adminButton.click()
      await expect(page.getByRole("link", { name: "Settings" })).toBeVisible()
    })
  }
})

test.describe("UF-2 checking how tonight went", () => {
  test("Home card -> Profile -> Match -> Rounds ?round=N -> player profile", async ({ page }) => {
    await page.goto("/s/squad")
    await page.locator(`a[href^="${profilePath}"]`).first().click()
    await expect(page).toHaveURL(/\/s\/squad\/p\/Player0-1000\/overview/, { timeout: 45_000 }) // first test: cold dev compile of the profile routes, slow on a loaded machine
    await expect(page.getByRole("heading", { name: "Player0#1000" })).toBeVisible()
    await expect(page.getByRole("heading", { name: "Recent matches" })).toBeVisible()

    await page.locator('a[href^="/s/squad/m/"]').first().click()
    await expect(page).toHaveURL(/\/s\/squad\/m\//)
    await expect(page.getByText("Your squad in this match")).toBeVisible()

    await page.goto(`${matchPath}?tab=rounds&round=3`)
    await expect(page.getByText("Round 3 ·")).toBeVisible()
    await expect(page.getByText("Kill feed")).toBeVisible()
    await page.goto(`${matchPath}?tab=rounds&round=5`)
    await expect(page.getByText("Round 5 ·")).toBeVisible()

    await page.goto(matchPath)
    await page.locator('a[href^="/s/squad/p/Player0-1000"]').first().click()
    await expect(page).toHaveURL(/\/s\/squad\/p\/Player0-1000/)
  })

  test("match tabs Scoreboard / Rounds / Economy", async ({ page }) => {
    await page.goto(matchPath)
    await page.getByRole("link", { name: "Rounds" }).click()
    await expect(page).toHaveURL(/tab=rounds/)
    await expect(page.getByText("Kill feed")).toBeVisible()
    await page.getByRole("link", { name: "Economy" }).click()
    await expect(page).toHaveURL(/tab=economy/)
  })
})

test.describe("UF-3 comparing within the squad", () => {
  test("Squad page renders records and awards", async ({ page }) => {
    await page.goto("/s/squad/squad")
    await expect(page.getByRole("heading", { name: "Squad", exact: true })).toBeVisible()
    await expect(page.getByText("Most kills in a Match").first()).toBeVisible()
    await expect(page.getByRole("heading", { name: "Records", exact: true }).first()).toBeVisible() // one Tracked Player: Records only, Awards need 3 ranked players
  })

  test("Mode filter changes numbers and is carried to the profile", async ({ page }) => {
    await page.goto(`${profilePath}/overview`)
    await expect(page.getByText("7 Matches").first()).toBeVisible()
    await page.getByRole("combobox", { name: "Mode" }).click()
    await page.getByRole("option", { name: "Unrated" }).click()
    await expect(page).toHaveURL(/mode=unrated/)
    await expect(page.getByText("1 Matches").first()).toBeVisible()
    await page.getByRole("link", { name: /^Matches/ }).click()
    await expect(page).toHaveURL(/\/matches\?.*mode=unrated/)
  })
})

test.describe("Profile", () => {
  test("every tab renders", async ({ page }) => {
    for (const tab of ["overview", "matches", "agents", "maps", "weapons", "teammates"]) {
      const response = await page.goto(`${profilePath}/${tab}`)
      expect(response?.status()).toBe(200)
      await expect(page.getByRole("main").getByRole("link", { name: "Compare" })).toBeVisible()
    }
  })

  test("old Riot ID redirects to the current one, keeping tab and filters", async ({ page }) => {
    await page.goto("/s/squad/p/oldname-1234/agents?mode=unrated")
    await expect(page).toHaveURL(/\/s\/squad\/p\/Player0-1000\/agents\?mode=unrated/)
    await expect(page.getByText("Player0#1000")).toBeVisible()
  })

  test("unknown Riot ID shows the not-found page", async ({ page }) => {
    // Not the HTTP status: with Partial Prerender the shell is flushed before the page runs notFound(), so production answers 200 (dev answered 404).
    await page.goto("/s/squad/p/nobody-0000/overview")
    await expect(page.getByText("This page could not be found")).toBeVisible()
  })
})

test("Compare page renders", async ({ page }) => {
  await page.goto("/s/squad/compare?players=Player0-1000")
  await expect(page.getByText("Player0#1000")).toBeVisible()
  await expect(page.getByText("Add a friend to compare")).toBeVisible()
})

test.describe("UF-5 fresh data while a page is open", () => {
  test("a live refresh keeps the scroll position and the selected tab", async ({ page }) => {
    const { sqlite, db } = openDatabase("data/e2e.db")
    const baselineJobId = db.select({ id: syncJobs.id }).from(syncJobs).orderBy(syncJobs.id).all().at(-1)?.id ?? 0
    try {
      const baselinePoll = page.waitForResponse(isBaselinePoll)
      await page.goto(`${matchPath}?tab=rounds&round=3`)
      await baselinePoll
      await expect(page.getByText("Kill feed")).toBeVisible()
      await expect(page.getByRole("button", { name: "not synced yet" })).toBeVisible()
      const scrollTarget = await page.evaluate(() => {
        window.scrollTo(0, 300)
        return window.scrollY
      })
      expect(scrollTarget).toBeGreaterThan(0) // the page is tall enough to scroll
      const now = Date.now()
      db.insert(syncJobs).values({ kind: "sync", status: "done", createdAt: now - 1000, finishedAt: now }).run()
      await expect(page.getByRole("button", { name: "synced just now" })).toBeVisible({ timeout: 25_000 }) // the refresh happened
      await expect(page).toHaveURL(/tab=rounds&round=3/)
      await expect(page.getByText("Kill feed")).toBeVisible()
      expect(await page.evaluate(() => window.scrollY)).toBe(scrollTarget)
    } finally {
      db.delete(syncJobs).where(gt(syncJobs.id, baselineJobId)).run()
      sqlite.close()
    }
  })

  test("a finished sync refreshes the open page in place; a failed job shows a banner", async ({ page }) => {
    const { sqlite, db } = openDatabase("data/e2e.db")
    const baselineJobId = db.select({ id: syncJobs.id }).from(syncJobs).orderBy(syncJobs.id).all().at(-1)?.id ?? 0
    try {
      const baselinePoll = page.waitForResponse(isBaselinePoll)
      await page.goto(`${profilePath}/overview`)
      await baselinePoll
      await expect(page.getByRole("button", { name: "not synced yet" })).toBeVisible()
      // Stand-in for the worker finishing a Sync; LiveRefresh polls every 10 s, no reload here.
      const now = Date.now()
      db.insert(syncJobs).values({ kind: "sync", status: "done", createdAt: now - 1000, finishedAt: now }).run()
      await expect(page.getByRole("button", { name: "synced just now" })).toBeVisible({ timeout: 25_000 })

      db.insert(syncJobs).values({ kind: "sync", status: "failed", error: "Henrik unreachable", createdAt: now + 1, finishedAt: now + 2 }).run()
      await expect(page.getByText("Sync failed: Henrik unreachable")).toBeVisible({ timeout: 25_000 })
      await expect(page.getByRole("heading", { name: "Recent matches" })).toBeVisible() // last saved data still shown
    } finally {
      db.delete(syncJobs).where(gt(syncJobs.id, baselineJobId)).run() // leave the e2e DB as seeded
      sqlite.close()
    }
  })
})
