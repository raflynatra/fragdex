import { expect, test } from "./fixtures"

const matchPath = "/s/squad/m/0a9df152-8d6f-4f3a-8bd3-65936d63db05"
const widths = [390, 768, 1440]
const tabs = [
  { name: "Scoreboard", url: matchPath },
  { name: "Rounds", url: `${matchPath}?tab=rounds` },
  { name: "Economy", url: `${matchPath}?tab=economy` },
]
const scoreboardColumns = ["ACS", "PS", "K", "D", "A", "+/-", "K/D", "ADR", "HS%", "FB", "FD", "MK"]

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

  test("both Scoreboard teams show the same columns", async ({ page }) => {
    await page.goto(matchPath)
    const headersOf = (label: string) => page.getByRole("region", { name: label }).getByRole("columnheader").allInnerTexts()
    const yourHeaders = await headersOf("Your team")
    expect(yourHeaders.slice(1)).toEqual(scoreboardColumns)
    expect((await headersOf("Enemy team")).slice(1)).toEqual(scoreboardColumns)
  })

  test("agent avatars load on the Scoreboard", async ({ page, context }) => {
    const reachable = await page.request.get("https://media.valorant-api.com/", { timeout: 5000 }).then(() => true, () => false)
    test.skip(!reachable, "valorant-api is not reachable from here")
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

    test("at 390px the Scoreboard tables scroll inside their card with the shared fade cue", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 900 })
      await page.goto(matchPath)
      for (const label of ["Your team", "Enemy team"]) {
        const scroller = page.getByRole("region", { name: label }).locator("table").locator("xpath=..")
        expect(await scroller.evaluate((element) => element.scrollWidth > element.clientWidth), `${label} scrolls sideways`).toBe(true)
        expect(await scroller.evaluate((element) => getComputedStyle(element).maskImage), `${label} has the cue`).not.toBe("none")
      }
    })

    test("the Economy chart scrolls inside a cue container at 390px and fills its card at 1440px", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 900 })
      await page.goto(`${matchPath}?tab=economy`)
      const chart = page.getByRole("img", { name: /Bar chart of average loadout/ })
      const scroller = chart.locator("xpath=..")
      expect(await scroller.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true)
      expect(await scroller.evaluate((element) => getComputedStyle(element).maskImage)).not.toBe("none")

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
