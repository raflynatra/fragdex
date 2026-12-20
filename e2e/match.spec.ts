import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

const matchPath = "/s/squad/m/0a9df152-8d6f-4f3a-8bd3-65936d63db05"
const widths = [390, 768, 1440]
const tabs = [
  { name: "Scoreboard", url: matchPath },
  { name: "Rounds", url: `${matchPath}?tab=rounds` },
  { name: "Economy", url: `${matchPath}?tab=economy` },
]
const scoreboardColumns = ["Player", "ACS", "K/D/A", "+/-", "K/D", "ADR", "PS", "HS%", "FB", "FD", "MK", "Rank"]
const priorityColumns = ["Player", "ACS", "K/D/A"]

test.describe("Match: tidy tabs", () => {
  test("the three tabs are links that keep the Match header", async ({ page }) => {
    await page.goto(matchPath)
    const nav = page.getByRole("navigation", { name: "Match sections" })
    await expect(nav.getByRole("link", { name: "Scoreboard" })).toHaveAttribute("aria-current", "page")
    for (const tab of ["Rounds", "Economy"]) {
      await nav.getByRole("link", { name: tab }).click()
      await expect(nav.getByRole("link", { name: tab })).toHaveAttribute("aria-current", "page")
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    }
  })

  test("agent avatars load on the Scoreboard", async ({ page, context }) => {
    const reachable = await page.request.get("https://media.valorant-api.com/", { timeout: 5000 }).then(() => true, () => false)
    test.skip(!process.env.CI && !reachable, "valorant-api is not reachable from here") // in CI an unreachable CDN must fail, not hide a real failure
    await context.unroute("https://media.valorant-api.com/**") // the fixtures abort external art by default
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 })
      await page.goto(matchPath)
      const avatars = page.getByRole("region", { name: "Your team" }).locator("img")
      await expect(avatars.first()).toBeVisible({ timeout: 20_000 })
      expect(await avatars.evaluateAll((images) => images.every((image) => (image as HTMLImageElement).naturalWidth > 0)), `avatars at ${width}px`).toBe(true)
    }
  })

  test.describe("layout", () => {
    // Layout needs Tailwind, which the default local webpack dev run does not have (see flows.spec.ts); CI and E2E_PRODUCTION=1 do.
    test.beforeEach(() => test.skip(!process.env.E2E_PRODUCTION, "layout assertions need real Tailwind"))

    const headersOf = (page: Page, label: string) => page.getByRole("region", { name: label }).getByRole("columnheader").allTextContents().then((headers) => headers.map((header) => header.toLowerCase()))
    const teams = ["Your team", "Enemy team"]

    test("at 1440px both Scoreboard teams show every column and no expander", async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto(matchPath)
      for (const label of teams) {
        expect(await headersOf(page, label), label).toEqual(scoreboardColumns.map((column) => column.toLowerCase()))
        await expect(page.getByRole("region", { name: label }).getByRole("button", { name: /Show more stats/ })).toHaveCount(0)
        await expect(page.getByRole("region", { name: label }).locator("details")).toHaveCount(0)
      }
    })

    test("at 390px each team shows the same priority columns, the expander reveals the rest and nothing scrolls sideways", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 900 })
      await page.goto(matchPath)
      for (const label of teams) {
        const team = page.getByRole("region", { name: label })
        expect(await headersOf(page, label), label).toEqual(priorityColumns.map((column) => column.toLowerCase()))
        const expander = team.getByRole("button", { name: /Show more stats/ }).first()
        await expect(expander).toHaveAttribute("aria-expanded", "false")
        await expander.click()
        await expect(expander).toHaveAttribute("aria-expanded", "true")
        const panel = team.locator("dl").first()
        for (const column of scoreboardColumns.slice(3)) await expect(panel.getByText(column, { exact: true }), `${label} panel ${column}`).toBeVisible()
        const table = team.getByRole("table")
        expect(await table.evaluate((element) => element.scrollWidth <= element.clientWidth), `${label} fits`).toBe(true)
        expect(await team.evaluate((element) => element.scrollWidth <= element.clientWidth), `${label} section fits`).toBe(true)
        // ACS is not squeezed out by the badges or the rank chip.
        const acsCell = team.getByRole("cell").nth(1)
        expect((await acsCell.boundingBox())!.width).toBeGreaterThanOrEqual(40)
      }
    })

    test("at 768px the Scoreboard shows only Player, ACS and K/D/A plus the expander", async ({ page }) => {
      await page.setViewportSize({ width: 768, height: 900 })
      await page.goto(matchPath)
      for (const label of teams) {
        expect(await headersOf(page, label), label).toEqual(priorityColumns.map((column) => column.toLowerCase()))
        await expect(page.getByRole("region", { name: label }).getByRole("button", { name: /Show more stats/ }).first()).toBeVisible()
      }
    })

    test("at 390px no squad-card stat is covered by the agent portrait", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 900 })
      await page.goto(matchPath)
      const cards = page.getByRole("region", { name: "Your squad in this match" }).locator("li")
      expect(await cards.count()).toBeGreaterThan(0)
      for (const card of await cards.all()) {
        const portrait = card.locator("img[aria-hidden]")
        if (!(await portrait.count()) || !(await portrait.first().isVisible())) continue
        const portraitBox = (await portrait.first().boundingBox())!
        for (const value of await card.locator("dd").all()) {
          const box = (await value.boundingBox())!
          const overlaps = box.x < portraitBox.x + portraitBox.width && portraitBox.x < box.x + box.width && box.y < portraitBox.y + portraitBox.height && portraitBox.y < box.y + box.height
          expect(overlaps, await value.innerText()).toBe(false)
        }
      }
    })

    test("the header shows one time reference, not a date and a relative age", async ({ page }) => {
      await page.goto(matchPath)
      const meta = await page.locator("header p").first().innerText()
      expect(meta).not.toMatch(/\bago\b/i)
    })

    test("at 390px a kill-feed name is not cut down to a single character", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 900 })
      await page.goto(`${matchPath}?tab=rounds`)
      const names = page.getByRole("heading", { name: "Kill feed" }).locator("xpath=following-sibling::ol[1]").locator("span[title]")
      expect(await names.count()).toBeGreaterThan(0)
      for (const name of await names.all()) {
        const shown = await name.evaluate((element) => ({ text: element.textContent!, clipped: element.scrollWidth > element.clientWidth, width: element.clientWidth }))
        if (shown.text.length <= 12) expect(shown.clipped, shown.text).toBe(false)
        else expect(shown.width, shown.text).toBeGreaterThanOrEqual(100)
      }
    })

    test("the Economy chart scrolls inside a cue container at 390px and fills its card at 1440px", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 900 })
      await page.goto(`${matchPath}?tab=economy`)
      const chart = page.getByRole("img", { name: /Bar chart of average loadout/ })
      const scroller = chart.locator("xpath=..")
      expect(await scroller.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true)
      expect(await scroller.evaluate((element) => getComputedStyle(element).maskImage)).not.toBe("none")
      await expect(scroller).toHaveAttribute("tabindex", "0")
      await scroller.focus()
      await expect(scroller).toBeFocused()
      expect(await scroller.evaluate((element) => getComputedStyle(element).boxShadow), "visible focus ring").not.toBe("none")

      await page.setViewportSize({ width: 1440, height: 900 })
      const [chartBox, cardBox] = await Promise.all([chart.boundingBox(), page.locator("section", { has: chart }).boundingBox()])
      expect(chartBox!.width / cardBox!.width).toBeGreaterThan(0.85)
    })

    for (const tab of tabs) {
      test(`the header shows map art on the ${tab.name} tab at every width`, async ({ page }) => {
        for (const width of widths) {
          await page.setViewportSize({ width, height: 900 })
          await page.goto(tab.url)
          expect(await page.locator("header").filter({ has: page.getByRole("heading", { level: 1 }) }).evaluate((element) => getComputedStyle(element).backgroundImage), `${width}px`).toContain("url(")
        }
      })
    }

    for (const width of widths) {
      test(`no horizontal page overflow on any tab at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 })
        for (const tab of tabs) {
          await page.goto(tab.url)
          await expect(page.getByRole("button", { name: "Account menu" })).toBeVisible()
          expect(await page.evaluate(() => document.documentElement.scrollWidth), `${tab.name} at ${width}px`).toBeLessThanOrEqual(width)
        }
      })
    }
  })
})
