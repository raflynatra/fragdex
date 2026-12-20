import { inArray } from "drizzle-orm"
import { openDatabase } from "@/db/connection"
import { playerAliases, players, squadPlayers } from "@/db/schema"
import { expect, test } from "./fixtures"

const widths = [390, 768, 1440]
const clonePrefix = "cp"
// Competitive fixture Matches: Player0 and Player4 played all 7, Player1 5, Player7 4, Player29 2. Cloned twice (3 sets): 21, 21, 15, 12 and 6.
// So with Player0, Player4, Player1 and Player29 selected, only Player29 (6 Matches) is under 10.
const trackedPlayers = [
  { puuid: "1696c909-3ea1-574e-8ca2-52329ec69778", riotId: "Player4#1004" },
  { puuid: "3b32e641-6c09-56fe-88dd-7a4c2d212bda", riotId: "Player1#1001" },
  { puuid: "616d171e-1e8b-5852-bccd-c5a498bcf98b", riotId: "Player29#1029" },
]
const comparePath = "/s/squad/compare?players=Player0-1000,Player4-1004,Player1-1001,Player29-1029"
const statTable = (page: import("@playwright/test").Page) => page.getByRole("table", { name: "Stat comparison" })

test.describe("Compare: grouped table", () => {
  test.beforeAll(() => {
    const { sqlite, db } = openDatabase("data/e2e.db")
    try {
      for (const player of trackedPlayers) {
        db.insert(players).values({ ...player, region: "ap" }).run()
        db.insert(playerAliases).values({ riotId: player.riotId.toLowerCase(), puuid: player.puuid, lastSeenAt: Date.now() }).run()
        db.insert(squadPlayers).values({ squadId: 1, puuid: player.puuid, addedAt: Date.now() }).run()
      }
      for (let copy = 1; copy <= 2; copy++) {
        for (const table of ["matches", "match_teams", "match_players"]) {
          const columns = (sqlite.prepare(`pragma table_info(${table})`).all() as { name: string }[]).map((column) => column.name)
          const selected = columns.map((column) => (column === "match_id" ? `'${clonePrefix}${copy}-' || match_id` : column === "started_at" ? `started_at - ${copy * 3_600_000}` : column))
          sqlite.exec(`insert into ${table} (${columns.join(",")}) select ${selected.join(",")} from ${table} where match_id not like '${clonePrefix}%' and match_id not like 'sq%'`)
        }
      }
    } finally {
      sqlite.close()
    }
  })
  test.afterAll(() => {
    const { sqlite, db } = openDatabase("data/e2e.db")
    try {
      for (const table of ["match_players", "match_teams", "matches"]) sqlite.exec(`delete from ${table} where match_id like '${clonePrefix}%'`)
      const puuids = trackedPlayers.map((player) => player.puuid)
      db.delete(squadPlayers).where(inArray(squadPlayers.puuid, puuids)).run()
      db.delete(playerAliases).where(inArray(playerAliases.puuid, puuids)).run()
      db.delete(players).where(inArray(players.puuid, puuids)).run()
    } finally {
      sqlite.close()
    }
  })

  test("a player under 10 Matches is greyed, never leads a stat, and the legend says 10", async ({ page }) => {
    await page.goto(comparePath)
    const table = statTable(page)
    await expect(table).toBeVisible()
    await expect(page.getByText(/Players under 10 Matches are greyed and can.t lead a stat/)).toBeVisible()
    const columnHeaders = table.getByRole("columnheader")
    await expect(columnHeaders.nth(1)).not.toHaveAttribute("data-muted", "")
    const greyedHeader = table.locator("thead th[data-muted]")
    await expect(greyedHeader).toHaveCount(1)
    await expect(greyedHeader).toContainText("Player29")
    await expect(greyedHeader).toContainText("under 10 Matches")
    // Every body row's greyed cell is the last column; none of them leads, while other players do.
    await expect(table.locator("tbody td[data-lead]").first()).toBeVisible()
    await expect(table.locator("tbody tr > td:last-child[data-lead]")).toHaveCount(0)
    await expect(table.locator("tbody tr > td:last-child[data-muted]").first()).toBeVisible()
  })

  test("a player at 10 Matches or more can lead", async ({ page }) => {
    // Player0 and Player4 have 21 Matches each: two contenders, so someone leads and nobody is greyed.
    await page.goto("/s/squad/compare?players=Player0-1000,Player4-1004")
    await expect(statTable(page).locator("tbody td[data-lead]").first()).toBeVisible()
    await expect(statTable(page).locator("thead th[data-muted]")).toHaveCount(0)
  })

  test("Together and Head-to-Head sit on the shared table, with the hidden-column note when nobody has met", async ({ page }) => {
    await page.goto(comparePath)
    const pairs = page.getByRole("table", { name: "Pairs" })
    await expect(pairs).toBeVisible()
    await expect(pairs.getByRole("row")).toHaveCount(1 + 6) // header + 6 pairs for 4 players
    await expect(pairs.getByRole("columnheader", { name: "Together", exact: true })).toBeVisible()
    await expect(page.getByText(/Head-to-Head is hidden: none of these players/)).toBeVisible()
    await expect(pairs.getByRole("columnheader", { name: "Head-to-Head" })).toHaveCount(0)
  })

  test.describe("layout", () => {
    // Layout needs Tailwind, which the default local webpack dev run does not have (see flows.spec.ts); CI and E2E_PRODUCTION=1 do.
    test.beforeEach(() => test.skip(!process.env.E2E_PRODUCTION, "layout assertions need real Tailwind"))

    test("a leading value is teal and the legend's Teal word matches it", async ({ page }) => {
      await page.goto(comparePath)
      const leadColour = await statTable(page).locator("tbody td[data-lead]").first().evaluate((cell) => getComputedStyle(cell).color)
      const legendColour = await page.getByText("Teal", { exact: true }).evaluate((word) => getComputedStyle(word).color)
      const plainColour = await statTable(page).locator("tbody td:not([data-lead]):not([data-muted])").first().evaluate((cell) => getComputedStyle(cell).color)
      expect(leadColour).toBe(legendColour)
      expect(leadColour).not.toBe(plainColour)
    })

    test("the greyed player's values are muted", async ({ page }) => {
      await page.goto(comparePath)
      const greyedColour = await statTable(page).locator("tbody tr > td:last-child[data-muted]").first().evaluate((cell) => getComputedStyle(cell).color)
      const plainColour = await statTable(page).locator("tbody td:not([data-lead]):not([data-muted])").first().evaluate((cell) => getComputedStyle(cell).color)
      expect(greyedColour).not.toBe(plainColour)
    })

    test("at 390px with four players no row label overlaps a value", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 900 })
      await page.goto(comparePath)
      await expect(statTable(page)).toBeVisible()
      const overlaps = await statTable(page).locator("tbody tr").evaluateAll((rows) => rows.flatMap((row) => {
        const label = row.querySelector("th[scope=row]")
        const firstValue = row.querySelector("td")
        if (!label || !firstValue) return []
        const labelBox = label.getBoundingClientRect()
        const valueBox = firstValue.getBoundingClientRect()
        const spills = label.scrollWidth > label.clientWidth + 1 || [...row.querySelectorAll("td")].some((cell) => cell.scrollWidth > cell.clientWidth + 1)
        return labelBox.right > valueBox.left + 0.5 || spills ? [label.textContent] : []
      }))
      expect(overlaps).toEqual([])
    })

    for (const width of widths) {
      test(`row labels and table headers use one case (uppercase, 11px) at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 })
        await page.goto(comparePath)
        await expect(statTable(page)).toBeVisible()
        const labelStyles = await page.locator("main th[scope=row], main [role=columnheader]").evaluateAll((labels) => labels.map((label) => {
          const style = getComputedStyle(label)
          return `${style.textTransform}/${style.fontSize}`
        }))
        expect(labelStyles.length).toBeGreaterThan(10)
        expect(new Set(labelStyles)).toEqual(new Set(["uppercase/11px"]))
      })

      test(`no horizontal overflow at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 })
        await page.goto(comparePath)
        await expect(statTable(page)).toBeVisible()
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
      })
    }

    test("the pair table shows an expander below lg and plain rows from lg", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 900 })
      await page.goto(comparePath)
      await expect(page.getByRole("button", { name: /^Show more stats for/ }).first()).toBeVisible()
      await page.setViewportSize({ width: 1440, height: 900 })
      await expect(page.getByRole("button", { name: /^Show more stats for/ }).first()).toBeHidden()
      await expect(page.getByRole("table", { name: "Pairs" }).getByRole("columnheader", { name: "W–L" })).toBeVisible()
    })

    test("at 390px the chip remove links and + add are at least 44px tall", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 900 })
      await page.goto(comparePath)
      for (const control of [page.getByRole("link", { name: /^Remove / }).first(), page.getByRole("button", { name: "+ add" })]) {
        expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      }
    })
  })
})
