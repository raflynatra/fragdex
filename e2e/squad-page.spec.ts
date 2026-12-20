import { inArray } from "drizzle-orm"
import { openDatabase } from "@/db/connection"
import { players, squadPlayers } from "@/db/schema"
import { expect, test } from "./fixtures"

const squadPath = "/s/squad/squad"
const widths = [390, 768, 1440]
const clonePrefix = "sq"
// Competitive fixture Matches: Player0 and Player4 played all 7, Player1 5, Player7 and Player8 4, Player29 2. Cloned twice (3 sets), Player0, Player4, Player1, Player7 and Player8 are ranked (12+ Matches), Player29 (6) is not.
// Player29 is seeded with the Most kills and Most First Bloods Records (a greyed Record holder). That leaves Player1 with no Award and no Record, only 2nd/3rd placements.
const trackedPlayers = [
  { puuid: "1696c909-3ea1-574e-8ca2-52329ec69778", riotId: "Player4#1004" },
  { puuid: "3b32e641-6c09-56fe-88dd-7a4c2d212bda", riotId: "Player1#1001" },
  { puuid: "c91fc827-17d5-5be1-b0f5-779ef6ad5503", riotId: "Player7#1007" },
  { puuid: "80c20246-b47f-50b8-ad8b-0dca5650694c", riotId: "Player8#1008" },
  { puuid: "616d171e-1e8b-5852-bccd-c5a498bcf98b", riotId: "Player29#1029" },
]
const player29 = trackedPlayers.find((player) => player.riotId.startsWith("Player29"))!

test.describe("Squad page: trophy cabinet", () => {
  test.beforeAll(() => {
    const { sqlite, db } = openDatabase("data/e2e.db")
    try {
      for (const player of trackedPlayers) {
        db.insert(players).values({ ...player, region: "ap" }).run()
        db.insert(squadPlayers).values({ squadId: 1, puuid: player.puuid, addedAt: Date.now() }).run()
      }
      for (let copy = 1; copy <= 2; copy++) {
        for (const table of ["matches", "match_teams", "match_players"]) {
          const columns = (sqlite.prepare(`pragma table_info(${table})`).all() as { name: string }[]).map((column) => column.name)
          const selected = columns.map((column) => (column === "match_id" ? `'${clonePrefix}${copy}-' || match_id` : column === "started_at" ? `started_at - ${copy * 3_600_000}` : column))
          sqlite.exec(`insert into ${table} (${columns.join(",")}) select ${selected.join(",")} from ${table} where match_id not like '${clonePrefix}%'`)
        }
      }
      // A greyed Record holder: Player29 (6 Matches, under 10) tops Most kills and Most First Bloods in one cloned Match.
      sqlite.exec(`update match_players set kills = 99, first_bloods = 50 where match_id like '${clonePrefix}1-%' and puuid = '${player29.puuid}'`)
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
      db.delete(players).where(inArray(players.puuid, puuids)).run()
    } finally {
      sqlite.close()
    }
  })

  test("Awards and Records each sit under their own label, with amber Records and the points rule", async ({ page }) => {
    await page.goto(squadPath)
    await expect(page.getByRole("heading", { name: "Trophy cabinet" })).toBeVisible()
    await expect(page.getByRole("heading", { name: "Awards", exact: true }).first()).toBeVisible()
    await expect(page.getByRole("heading", { name: "Records", exact: true }).first()).toBeVisible()
    await expect(page.getByRole("region", { name: /^Records held by/ }).getByText("Most kills in a Match")).toBeVisible()
    await expect(page.getByText("Points rule.")).toBeVisible()
    await expect(page.getByText(/3 pts for 1st, 2 for 2nd and 1 for 3rd/)).toBeVisible()
    await expect(page.getByText(/\b1 pts\b/)).toHaveCount(0)
    await expect(page.getByText(/^\d+ pts?$/).first()).toBeVisible()
  })

  test("a player under 10 Matches is listed greyed and never holds an Award or leads the standing", async ({ page }) => {
    await page.goto(squadPath)
    // Player29 holds the seeded Record, so they have a greyed card instead of a "Not ranked yet" line.
    await expect(page.getByRole("list", { name: "Trophy cabinet cards" }).locator(":scope > li", { hasText: "Player29#1029" })).toHaveAttribute("data-muted", "true")
    await expect(page.getByRole("region", { name: "Awards held by Player29#1029" })).toHaveCount(0)
    await expect(page.getByRole("region", { name: "Awards held by Player0#1000" }).or(page.getByRole("region", { name: "Awards held by Player4#1004" })).first()).toBeVisible()
    await expect(page.locator("li", { hasText: "Player29#1029" }).filter({ hasText: "Squad MVP" })).toHaveCount(0)
  })

  test("ranked cards precede greyed cards, and no player is both carded and listed as not ranked", async ({ page }) => {
    await page.goto(squadPath)
    await expect(page.getByRole("heading", { name: "Trophy cabinet" })).toBeVisible()
    const cards = page.getByRole("list", { name: "Trophy cabinet cards" }).locator(":scope > li")
    await expect(cards.first()).toBeVisible()
    const greyedFlags = await cards.evaluateAll((items) => items.map((item) => item.hasAttribute("data-muted")))
    expect(greyedFlags).toContain(true) // the seeded Player29 Record
    expect(greyedFlags).toContain(false)
    expect(greyedFlags.join()).not.toMatch(/true.*false/)
    const greyedCard = cards.filter({ hasText: "Player29#1029" })
    await expect(greyedCard).toHaveAttribute("data-muted", "true")
    await expect(greyedCard.getByText("Most kills in a Match")).toBeVisible()
    await expect(page.getByRole("region", { name: "Not ranked yet" })).toHaveCount(0)
  })

  test("the Squad MVP card comes first", async ({ page }) => {
    await page.goto(squadPath)
    const cards = page.getByRole("list", { name: "Trophy cabinet cards" }).locator(":scope > li")
    await expect(cards.first()).toContainText("Squad MVP")
  })

  test("a ranked player's 2nd and 3rd Award placements show as a line on their card", async ({ page }) => {
    await page.goto(squadPath)
    const line = page.getByTestId("placements").first()
    await expect(line).toBeVisible()
    await expect(line).toHaveText(/^(2nd|3rd) [A-Za-z ]+( · (2nd|3rd) [A-Za-z ]+)*$/)
  })

  test("a ranked player whose points come only from placements still has a card", async ({ page }) => {
    await page.goto(squadPath)
    const cards = page.getByRole("list", { name: "Trophy cabinet cards" }).locator(":scope > li")
    await expect(cards.first()).toBeVisible()
    const placementOnly = cards.filter({ hasText: "Player1#1001" }).filter({ has: page.getByTestId("placements") }).filter({ hasNot: page.getByRole("region", { name: /^Awards held by/ }) }).filter({ hasNot: page.getByRole("region", { name: /^Records held by/ }) })
    await expect(placementOnly.first()).toBeVisible()
    await expect(placementOnly.first()).not.toHaveAttribute("data-muted", "")
    await expect(placementOnly.first()).toContainText(/\d+ pts?/)
  })

  test.describe("layout", () => {
    // Layout needs Tailwind, which the default local webpack dev run does not have (see flows.spec.ts); CI and E2E_PRODUCTION=1 do.
    test.beforeEach(() => test.skip(!process.env.E2E_PRODUCTION, "layout assertions need real Tailwind"))

    test("section labels are 11px", async ({ page }) => {
      await page.goto(squadPath)
      for (const name of ["Awards", "Records"]) expect(await page.getByRole("heading", { name, exact: true }).first().evaluate((heading) => getComputedStyle(heading).fontSize)).toBe("11px")
    })

    test("a Record link shows a focus ring when focused by keyboard", async ({ page }) => {
      await page.goto(squadPath)
      const recordLink = page.getByRole("region", { name: /^Records held by/ }).first().getByRole("link").first()
      for (let presses = 0; presses < 80 && !(await recordLink.evaluate((link) => link === document.activeElement)); presses++) await page.keyboard.press("Tab")
      expect(await recordLink.evaluate((link) => getComputedStyle(link).boxShadow)).not.toBe("none")
    })

    test("the page uses the shared max-w-7xl width", async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto(squadPath)
      const main = await page.locator("main").boundingBox()
      expect(main?.width).toBe(1280)
      const heading = await page.getByRole("heading", { name: "Squad", exact: true }).boundingBox()
      expect(heading!.x).toBe(main!.x + 24) // px-6
    })

    for (const width of widths) {
      test(`no horizontal overflow at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 })
        await page.goto(squadPath)
        await expect(page.getByRole("heading", { name: "Trophy cabinet" })).toBeVisible()
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
      })
    }
  })
})
