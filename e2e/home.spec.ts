import { inArray } from "drizzle-orm"
import { openDatabase } from "@/db/connection"
import { players, squadPlayers } from "@/db/schema"
import { squads } from "@/db/schema"
import { expect, test } from "./fixtures"
import { readDatabase } from "./harness"

const homePath = "/s/squad"
const widths = [390, 768, 1440]
const clonedMatchPrefix = "clone"
// Recorded in the fixture Matches (8, 5 and 4 of the 8) but not tracked: tracking them gives the Squad three players, the Awards' minimum.
const extraPlayers = [
  { puuid: "1696c909-3ea1-574e-8ca2-52329ec69778", riotId: "Player4#1004" },
  { puuid: "3b32e641-6c09-56fe-88dd-7a4c2d212bda", riotId: "Player5#1005" },
  { puuid: "80c20246-b47f-50b8-ad8b-0dca5650694c", riotId: "Player6#1006" }, // 4 Matches: Win% under 5
]

function trackExtraPlayers() {
  const { sqlite, db } = openDatabase("data/e2e.db")
  try {
    for (const { puuid, riotId } of extraPlayers) {
      db.insert(players).values({ puuid, riotId, region: "ap" }).run()
      db.insert(squadPlayers).values({ squadId: 1, puuid, addedAt: Date.now() }).run()
    }
  } finally {
    sqlite.close()
  }
}

function untrackExtraPlayers() {
  const { sqlite, db } = openDatabase("data/e2e.db")
  try {
    const puuids = extraPlayers.map((player) => player.puuid)
    db.delete(squadPlayers).where(inArray(squadPlayers.puuid, puuids)).run()
    db.delete(players).where(inArray(players.puuid, puuids)).run()
  } finally {
    sqlite.close()
  }
}

/** Copies every fixture Match `copies` times (new ids, earlier start) so the Player reaches the Matches the Awards need. */
function cloneMatches(copies: number) {
  const { sqlite } = openDatabase("data/e2e.db")
  try {
    for (let copy = 1; copy <= copies; copy++) {
      for (const table of ["matches", "match_teams", "match_players"]) {
        const columns = (sqlite.prepare(`pragma table_info(${table})`).all() as { name: string }[]).map((column) => column.name)
        const selected = columns.map((column) => (column === "match_id" ? `'${clonedMatchPrefix}${copy}-' || match_id` : column === "started_at" ? `started_at - ${copy * 3_600_000}` : column))
        sqlite.exec(`insert into ${table} (${columns.join(",")}) select ${selected.join(",")} from ${table} where match_id not like '${clonedMatchPrefix}%'`)
      }
    }
  } finally {
    sqlite.close()
  }
}

function removeClonedMatches() {
  const { sqlite } = openDatabase("data/e2e.db")
  try {
    for (const table of ["match_players", "match_teams", "matches"]) sqlite.exec(`delete from ${table} where match_id like '${clonedMatchPrefix}%'`)
  } finally {
    sqlite.close()
  }
}

test.describe("Squad Home roster board", () => {
  test.beforeAll(trackExtraPlayers)
  test.afterAll(untrackExtraPlayers)

  test("the title is the Squad's name, with the player count, Mode and Act under it", async ({ page }) => {
    const squadName = readDatabase((db) => db.select().from(squads).get()!.name)
    await page.goto(homePath)
    await expect(page.getByRole("heading", { level: 1, name: squadName })).toBeVisible()
    await expect(page.getByText(/^\d+ Tracked Players? · .+ · .+/).first()).toBeVisible()
  })

  test("a Home row links to the player's Profile", async ({ page }) => {
    await page.goto(homePath)
    await page.getByRole("table", { name: "Tracked Players" }).getByRole("link", { name: "Player0#1000" }).click()
    await expect(page).toHaveURL(/\/s\/squad\/p\/Player0-1000\/overview/, { timeout: 45_000 })
  })

  test.describe("layout", () => {
    // Layout needs Tailwind, which the default local webpack dev run does not have (see flows.spec.ts); CI and E2E_PRODUCTION=1 do.
    test.beforeEach(() => test.skip(!process.env.E2E_PRODUCTION, "layout assertions need real Tailwind"))

    test("at 1440px the table shows every column as plain rows with no expander", async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto(homePath)
      const roster = page.getByRole("table", { name: "Tracked Players" })
      for (const header of ["Player", "Rank", "Win%", "Active", "Last 10", "ACS", "K/D"]) await expect(roster.getByRole("columnheader", { name: header, exact: true })).toBeVisible()
      await expect(roster.getByRole("button", { name: /Show more stats/ })).toBeHidden()
      await expect(page.getByRole("heading", { name: "Recent Matches" })).toBeVisible()
    })

    test("at 390px a row shows Player and Rank and an expander lists the rest", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 900 })
      await page.goto(homePath)
      const roster = page.getByRole("table", { name: "Tracked Players" })
      await expect(roster.getByRole("columnheader", { name: "Rank", exact: true })).toBeVisible()
      await expect(roster.getByRole("columnheader", { name: "ACS", exact: true })).toBeHidden()
      const expander = roster.getByRole("button", { name: /Show more stats for/ }).first()
      await expander.click()
      await expect(expander).toHaveAttribute("aria-expanded", "true")
      const panel = page.locator(`#${await expander.getAttribute("aria-controls")}`)
      for (const label of ["Win%", "Active", "Last 10", "ACS", "K/D"]) await expect(panel.getByText(label, { exact: true })).toBeVisible()
    })

    for (const width of [390, 768]) {
      test(`at ${width}px the Rank cell shows the full tier name`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 })
        await page.goto(homePath)
        const tierNames = page.getByRole("table", { name: "Tracked Players" }).locator('[role="cell"] span.truncate.text-sm.font-medium')
        await expect(tierNames.first()).toBeVisible()
        for (const tierName of await tierNames.all()) expect(await tierName.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
      })
    }

    test("at 390px the Player name and its sub-line are not truncated", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 900 })
      await page.goto(homePath)
      const roster = page.getByRole("table", { name: "Tracked Players" })
      await expect(roster.getByRole("link", { name: "Player0#1000" })).toBeVisible()
      const texts = roster.locator('[role="cell"]').first().locator("a, span.whitespace-nowrap")
      for (const text of await texts.all()) expect(await text.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
    })

    test("at 390px the expander shows the full Riot ID of the row", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 900 })
      await page.goto(homePath)
      const expander = page.getByRole("table", { name: "Tracked Players" }).getByRole("button", { name: /Show more stats for/ }).first()
      const riotId = (await expander.getAttribute("aria-label"))!.replace("Show more stats for ", "")
      await expander.click()
      await expect(page.locator(`#${await expander.getAttribute("aria-controls")}`).getByText(riotId, { exact: true })).toBeVisible()
    })

    test("a Win% under 5 Matches is muted and marked n<5", async ({ page }) => {
      await page.goto(homePath)
      await expect(page.getByRole("table", { name: "Tracked Players" }).getByText("n<5").first()).toBeVisible()
    })

    test.describe("with enough Matches for rate colouring and Highlights", () => {
      test.beforeAll(() => cloneMatches(2))
      test.afterAll(removeClonedMatches)

      test("a Win% from 5 Matches up is coloured and has no n<5 marker", async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 })
        await page.goto(homePath)
        const roster = page.getByRole("table", { name: "Tracked Players" })
        await expect(roster.getByText("n<5")).toHaveCount(0)
        await expect(roster.getByText(/^\d+\.\d%$/).first()).toBeVisible()
        const winPercents = await roster.getByText(/^\d+\.\d%$/).all()
        expect(winPercents.length).toBeGreaterThan(0)
        for (const winPercent of winPercents) {
          const percent = parseFloat((await winPercent.textContent())!)
          if (percent >= 50) await expect(winPercent).toHaveClass(/text-win/)
          else if (percent < 45) await expect(winPercent).toHaveClass(/text-loss/)
          else await expect(winPercent).not.toHaveClass(/text-(win|loss)/)
        }
      })

      test("at 390px the Highlight cards scroll sideways inside a snapping container with the overflow fade", async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 900 })
        await page.goto(homePath)
        const highlights = page.getByRole("region", { name: "Highlights" })
        await expect(highlights.getByRole("link")).not.toHaveCount(0)
        const scroller = highlights.locator("div").first()
        await expect(scroller).toHaveCSS("scroll-snap-type", /x/)
        await expect(scroller).not.toHaveCSS("mask-image", "none")
        expect(await scroller.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true)
      })

      test("at 1440px the Highlight cards show in one row without a scroll container", async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 })
        await page.goto(homePath)
        const scroller = page.getByRole("region", { name: "Highlights" }).locator("div").first()
        expect(await scroller.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
      })
    })

    test.describe("no horizontal page overflow", () => {
      for (const width of widths) {
        test(`at ${width}px on Home`, async ({ page }) => {
          await page.setViewportSize({ width, height: 900 })
          await page.goto(homePath)
          await expect(page.getByRole("table", { name: "Tracked Players" })).toBeVisible()
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
        })
      }
    })
  })
})
