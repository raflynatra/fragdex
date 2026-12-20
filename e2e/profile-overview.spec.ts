import { expect, test } from "./fixtures"

const overviewPath = "/s/squad/p/Player0-1000/overview"
const widths = [390, 768, 1440]
const statLabels = ["ACS", "Performance Score", "K/D", "ADR", "HS%", "KAST"]

test.describe("Profile hero and Overview", () => {
  // Layout needs Tailwind, which the default local webpack dev run does not have (see flows.spec.ts); CI and E2E_PRODUCTION=1 do.
  test.beforeEach(() => test.skip(!process.env.E2E_PRODUCTION, "layout assertions need real Tailwind"))

  for (const width of widths) {
    test(`at ${width}px the hero is a full-width band with no radius, and the page does not overflow sideways`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto(overviewPath)
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Player0#1000")
      const hero = page.locator("main header").first()
      await expect(hero.getByRole("link", { name: "Compare" })).toBeVisible()
      await expect(hero.getByRole("navigation", { name: "Profile sections" })).toBeVisible()
      const heroBox = (await hero.boundingBox())!
      expect(Math.round(heroBox.width)).toBe(width)
      expect(await hero.evaluate((element) => getComputedStyle(element).borderRadius)).toBe("0px")
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    })
  }

  test("stat labels use the shared 11px uppercase muted style", async ({ page }) => {
    await page.goto(overviewPath)
    for (const label of statLabels) {
      const labelElement = page.getByText(label, { exact: true }).first()
      await expect(labelElement).toBeVisible()
      const style = await labelElement.evaluate((element) => ({ size: getComputedStyle(element).fontSize, transform: getComputedStyle(element).textTransform }))
      expect(style, label).toEqual({ size: "11px", transform: "uppercase" })
    }
  })

  test("every Overview section heading uses the one shared style", async ({ page }) => {
    await page.goto(overviewPath)
    const headings = page.locator("main").getByRole("heading", { level: 2 })
    await expect(headings.first()).toBeVisible()
    const styles = await headings.evaluateAll((elements) => elements.map((element) => {
      const style = getComputedStyle(element)
      return `${style.fontFamily}|${style.fontSize}|${style.textTransform}`
    }))
    expect(styles.length).toBeGreaterThan(1)
    expect(new Set(styles).size).toBe(1)
    expect(styles[0]).toContain("uppercase")
  })

  test("Overview stat sparklines are teal, not green or red", async ({ page }) => {
    await page.goto(overviewPath)
    const sparklines = page.getByRole("img", { name: /per Match$/ })
    await expect(sparklines).toHaveCount(statLabels.length)
    const tealColour = await page.locator("main").evaluate((element) => {
      const probe = document.createElement("span")
      probe.className = "text-primary"
      element.appendChild(probe)
      const colour = getComputedStyle(probe).color
      probe.remove()
      return colour
    })
    for (const sparkline of await sparklines.all()) {
      expect(await sparkline.evaluate((element) => getComputedStyle(element).color)).toBe(tealColour)
    }
  })

  test("at 390px the tab links are at least 44px tall and the strip shows an overflow cue", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await page.goto(overviewPath)
    const tabs = page.getByRole("navigation", { name: "Profile sections" })
    for (const link of await tabs.getByRole("link").all()) {
      expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    }
    const scroller = tabs.locator("xpath=..")
    expect(await scroller.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true)
    expect(await scroller.evaluate((element) => getComputedStyle(element).maskImage)).not.toBe("none")
  })
})
