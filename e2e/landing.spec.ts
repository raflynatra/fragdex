import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

const widths = [390, 768, 1440]

test.describe("signed-out landing", () => {
  test.use({ isSignedIn: false })

  test("/ shows the landing and makes no request for user or Squad data", async ({ page }) => {
    const requestedPaths: string[] = []
    page.on("request", (request) => requestedPaths.push(new URL(request.url()).pathname))
    await page.goto("/")
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole("heading", { level: 1 })).toContainText("carrying")
    await expect(page.getByRole("banner").getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in")
    await expect(page.getByRole("heading", { name: "Good to know" })).toBeVisible()
    await expect(page.getByRole("button", { name: "Continue with Discord" })).toBeVisible()
    await expect(page.getByText("isn't endorsed by Riot Games").last()).toBeVisible()
    await expect(page.getByText("Sample data").first()).toBeVisible()
    expect(requestedPaths.filter((path) => path.startsWith("/api/") || path.startsWith("/s/"))).toEqual([])
  })

  test("the hero call to action opens sign-in", async ({ page }) => {
    await page.goto("/")
    await page.getByRole("main").getByRole("link", { name: "Sign in" }).click()
    await expect(page).toHaveURL(/\/sign-in$/)
  })

  test("another protected URL still redirects to sign-in and back", async ({ page }) => {
    await page.goto("/s/squad/compare")
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fs%2Fsquad%2Fcompare$/)
  })

  test.describe("layout", () => {
    // Layout needs Tailwind, which the default local webpack dev run does not have (see flows.spec.ts); CI and E2E_PRODUCTION=1 do.
    test.beforeEach(() => test.skip(!process.env.E2E_PRODUCTION, "layout assertions need real Tailwind"))

    for (const width of widths) {
      test(`no horizontal overflow at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 })
        await page.goto("/")
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
        const { scrollWidth, clientWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }))
        expect(scrollWidth).toBeLessThanOrEqual(clientWidth)
      })
    }

    for (const [name, locate] of [["nav section link", (page: Page) => page.getByRole("banner").getByRole("link", { name: "Features" })], ["FAQ summary", (page: Page) => page.locator("summary").first()]] as const) {
      test(`${name} shows a focus indicator when reached with the keyboard`, async ({ page }) => {
        await page.goto("/")
        const target = locate(page)
        for (let tabCount = 0; tabCount < 40 && !(await target.evaluate((element) => element === document.activeElement)); tabCount++) await page.keyboard.press("Tab")
        await expect(target).toBeFocused()
        const { boxShadow, outlineStyle } = await target.evaluate((element) => ({ boxShadow: getComputedStyle(element).boxShadow, outlineStyle: getComputedStyle(element).outlineStyle }))
        expect(boxShadow !== "none" || outlineStyle !== "none").toBe(true)
      })
    }

    test("below md the nav sign-in button is 44px tall and the Reyna portrait is hidden", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 800 })
      await page.goto("/")
      const signInBox = (await page.getByRole("banner").getByRole("link", { name: "Sign in" }).boundingBox())!
      expect(signInBox.height).toBeGreaterThanOrEqual(44)
      await expect(page.locator('img[src*="a3bfb853"]')).toBeHidden()
    })
  })
})

test("a signed-in User at / keeps today's behaviour (straight into the one Squad)", async ({ page }) => {
  await page.goto("/")
  await expect(page).toHaveURL(/\/s\/squad$/)
  await expect(page.getByRole("heading", { name: "The squad" })).toBeVisible()
})
