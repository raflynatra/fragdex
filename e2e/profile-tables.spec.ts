import { and, eq } from "drizzle-orm"
import { openDatabase } from "@/db/connection"
import { matchPlayers, players, squadPlayers } from "@/db/schema"
import { expect, test } from "./fixtures"

const profilePath = "/s/squad/p/Player0-1000"
const widths = [390, 768, 1440]
const teammate = { puuid: "1696c909-3ea1-574e-8ca2-52329ec69778", riotId: "Player4#1004" } // recorded in every fixture Match, in Player0's Party
const clonedMatchPrefix = "clone"
const flippedMatchId = "0a9df152-8d6f-4f3a-8bd3-65936d63db05" // Player4 is on Player0's team here

type Sqlite = ReturnType<typeof openDatabase>["sqlite"]

/** Copies every fixture Match `copies` times (new ids, earlier start) so the Matches tab has more than one page. */
function cloneMatches(sqlite: Sqlite, copies: number) {
  for (let copy = 1; copy <= copies; copy++) {
    for (const table of ["matches", "match_teams", "match_players"]) {
      const columns = (sqlite.prepare(`pragma table_info(${table})`).all() as { name: string }[]).map((column) => column.name)
      const selected = columns.map((column) => (column === "match_id" ? `'${clonedMatchPrefix}${copy}-' || match_id` : column === "started_at" ? `started_at - ${copy * 3_600_000}` : column))
      sqlite.exec(`insert into ${table} (${columns.join(",")}) select ${selected.join(",")} from ${table} where match_id not like '${clonedMatchPrefix}%'`)
    }
  }
}

test.describe("Profile tabs: table pattern", () => {
  test.beforeAll(() => {
    const { sqlite, db } = openDatabase("data/e2e.db")
    try {
      db.insert(players).values({ puuid: teammate.puuid, riotId: teammate.riotId, region: "ap" }).run() // Player4 becomes a second Tracked Player
      db.insert(squadPlayers).values({ squadId: 1, puuid: teammate.puuid, addedAt: Date.now() }).run()
    } finally {
      sqlite.close()
    }
  })
  test.afterAll(() => {
    const { sqlite, db } = openDatabase("data/e2e.db")
    try {
      db.delete(squadPlayers).where(eq(squadPlayers.puuid, teammate.puuid)).run()
      db.delete(players).where(eq(players.puuid, teammate.puuid)).run()
    } finally {
      sqlite.close()
    }
  })

  test.describe("layout", () => {
    // Layout needs Tailwind, which the default local webpack dev run does not have (see flows.spec.ts); CI and E2E_PRODUCTION=1 do.
    test.beforeEach(() => test.skip(!process.env.E2E_PRODUCTION, "layout assertions need real Tailwind"))

    const tablesAtLg = [
      { tab: "agents", table: "Agents", headers: ["Agent", "Matches", "Win%", "K/D", "ACS", "ADR", "HS%"] },
      { tab: "maps", table: "Maps", headers: ["Map", "Matches", "Win%", "ACS", "Atk %", "Def %"] },
      { tab: "weapons", table: "Weapons", headers: ["Weapon", "Kills", "Share", "K/D", "Longest kill"] },
      { tab: "teammates", table: "Teammates", headers: ["Teammate", "Together", "Win% together"] },
    ]

    for (const width of [1024, 1440]) {
      test(`at ${width}px every column shows as plain rows with no expander`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 })
        for (const { tab, table, headers } of tablesAtLg) {
          await page.goto(`${profilePath}/${tab}`)
          const dataTable = page.getByRole("table", { name: table })
          await expect(dataTable).toBeVisible()
          for (const header of headers) await expect(dataTable.getByRole("columnheader", { name: header, exact: true })).toBeVisible()
          await expect(page.getByRole("button", { name: /Show more stats/ }).first()).toBeHidden()
        }
        await page.goto(`${profilePath}/matches`)
        await expect(page.getByRole("button", { name: /Show more stats/ }).first()).toBeHidden()
        await expect(page.getByText("ACS", { exact: true }).first()).toBeVisible()
        await expect(page.getByText("ADR", { exact: true }).first()).toBeVisible()
        await expect(page.getByText("HS", { exact: true }).first()).toBeVisible()
      })
    }

    test("below lg a row shows its priority columns and a keyboard-reachable expander lists the rest", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 900 })
      await page.goto(`${profilePath}/agents`)
      const agents = page.getByRole("table", { name: "Agents" })
      await expect(agents.getByRole("columnheader", { name: "Win%", exact: true })).toBeVisible()
      await expect(agents.getByRole("columnheader", { name: "ADR", exact: true })).toBeHidden()
      const expander = agents.getByRole("button", { name: /Show more stats for/ }).first()
      await expect(expander).toHaveAttribute("aria-expanded", "false")
      await expander.focus()
      await page.keyboard.press("Enter")
      await expect(expander).toHaveAttribute("aria-expanded", "true")
      const panel = page.locator(`#${await expander.getAttribute("aria-controls")}`)
      for (const label of ["K/D", "ACS", "ADR", "HS%"]) await expect(panel.getByText(label, { exact: true })).toBeVisible()
      await page.keyboard.press("Enter")
      await expect(expander).toHaveAttribute("aria-expanded", "false")
    })

    test("a Match row has one anatomy on the Overview and the Matches tab: stripe, agent, K/D/A and an expander for ACS, ADR and HS below lg", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 900 })
      for (const tab of ["overview", "matches"]) {
        await page.goto(`${profilePath}/${tab}`)
        const firstRow = page.getByRole("main").getByRole("list").filter({ has: page.getByRole("button", { name: /Show more stats for/ }) }).first().getByRole("listitem").first()
        await expect(firstRow.getByLabel("Kills, deaths, assists")).toBeVisible()
        await firstRow.getByRole("button", { name: /Show more stats for/ }).click()
        for (const label of ["ACS", "ADR", "HS%"]) await expect(firstRow.locator("dt", { hasText: label })).toBeVisible()
      }
    })

    test("at 390px a Matches row shows its map name and full score, and the Teammates Win% header stays on one line", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 900 })
      await page.goto(`${profilePath}/matches`)
      const firstRow = page.getByRole("main").getByRole("listitem").filter({ has: page.getByRole("button", { name: /Show more stats for/ }) }).first()
      await expect(firstRow.getByText(/^\d+ : \d+$/)).toBeVisible()
      const mapName = firstRow.locator("p.sm\\:hidden")
      await expect(mapName).toBeVisible()
      expect(await mapName.evaluate((element) => element.scrollWidth <= element.clientWidth), "map name is not truncated").toBe(true)
      await page.goto(`${profilePath}/teammates`)
      const header = page.getByRole("table", { name: "Teammates" }).getByRole("columnheader", { name: "Win% together", exact: true })
      expect((await header.boundingBox())!.height).toBeLessThan(20)
    })

    test.describe("no horizontal page overflow", () => {
      for (const width of widths) {
        test(`at ${width}px on every Profile tab`, async ({ page }) => {
          await page.setViewportSize({ width, height: 900 })
          for (const tab of ["matches", "agents", "maps", "weapons", "teammates"]) {
            await page.goto(`${profilePath}/${tab}`)
            await expect(page.getByRole("button", { name: "Account menu" })).toBeVisible()
            expect(await page.evaluate(() => document.documentElement.scrollWidth), `${tab} at ${width}px`).toBeLessThanOrEqual(width)
          }
        })
      }
    })
  })

  test("Win% under 5 Matches is muted and marked n<5", async ({ page }) => {
    await page.goto(`${profilePath}/agents`)
    const agents = page.getByRole("table", { name: "Agents" })
    await expect(agents.getByText("n<5").first()).toBeVisible()
  })

  test("Head-to-Head is hidden with a note while empty and shows once a Head-to-Head Match exists", async ({ page }) => {
    await page.goto(`${profilePath}/teammates`)
    const teammates = page.getByRole("table", { name: "Teammates" })
    await expect(teammates.getByRole("link", { name: teammate.riotId })).toBeVisible()
    await expect(teammates.getByRole("columnheader", { name: "Head-to-Head" })).toHaveCount(0)
    await expect(page.getByText(/Head-to-Head is hidden/)).toBeVisible()

    const { sqlite, db } = openDatabase("data/e2e.db")
    try {
      db.update(matchPlayers).set({ teamId: "Red", partyId: null }).where(and(eq(matchPlayers.matchId, flippedMatchId), eq(matchPlayers.puuid, teammate.puuid))).run() // Player4 now faces Player0
      await page.goto(`${profilePath}/teammates`)
      await expect(teammates.getByRole("columnheader", { name: "Head-to-Head" })).toBeVisible()
      await expect(page.getByText(/Head-to-Head is hidden/)).toHaveCount(0)
    } finally {
      db.update(matchPlayers).set({ teamId: "Blue", partyId: "bf2557c1-84c7-48de-8ff9-ea0b71b20633" }).where(and(eq(matchPlayers.matchId, flippedMatchId), eq(matchPlayers.puuid, teammate.puuid))).run()
      sqlite.close()
    }
  })

  test.describe("with more than one page of Matches", () => {
    test.beforeAll(() => {
      const { sqlite } = openDatabase("data/e2e.db")
      try {
        cloneMatches(sqlite, 3)
      } finally {
        sqlite.close()
      }
    })
    test.afterAll(() => {
      const { sqlite } = openDatabase("data/e2e.db")
      try {
        for (const table of ["match_players", "match_teams", "matches"]) sqlite.exec(`delete from ${table} where match_id like '${clonedMatchPrefix}%'`)
      } finally {
        sqlite.close()
      }
    })

    test("Matches paginate 20 at a time with Newer, Older and a range label", async ({ page }) => {
      await page.goto(`${profilePath}/matches`)
      const pagination = page.getByRole("navigation", { name: "Pagination" })
      await expect(pagination.getByText(/^1–20 of \d+$/)).toBeVisible()
      await expect(pagination.getByText("← Newer")).toHaveAttribute("aria-disabled", "true")
      await pagination.getByRole("link", { name: "Older →" }).click()
      await expect(page).toHaveURL(/page=2/)
      await expect(pagination.getByText(/^21–\d+ of \d+$/)).toBeVisible()
      await expect(pagination.getByText("Older →")).toHaveAttribute("aria-disabled", "true")
      await pagination.getByRole("link", { name: "← Newer" }).click()
      await expect(pagination.getByText(/^1–20 of \d+$/)).toBeVisible()
    })

    test("the Matches filters are shadcn selects and narrow the list; changing one returns to page 1", async ({ page }) => {
      await page.goto(`${profilePath}/matches?page=2`)
      await expect(page.locator("main select")).toHaveCount(0)
      await page.getByRole("combobox", { name: "Result" }).click()
      await page.getByRole("option", { name: "Victory" }).click()
      await expect(page).toHaveURL(/result=W/)
      await expect(page).not.toHaveURL(/page=/)
      await expect(page.getByRole("main").getByRole("link", { name: "Victory" }).first()).toBeVisible()
      await expect(page.getByRole("main").getByRole("link", { name: "Defeat" })).toHaveCount(0)
    })
  })
})
