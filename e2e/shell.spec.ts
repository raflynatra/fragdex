import { eq } from "drizzle-orm"
import { sessions, users } from "@/db/schema"
import { seedSignedInUser } from "./auth-session"
import { expect, signedInCookie, test } from "./fixtures"
import { readDatabase } from "./harness"

const widths = [390, 768, 1440]

test.describe("shell A", () => {
  // Layout needs Tailwind, which the default local webpack dev run does not have (see flows.spec.ts); CI and E2E_PRODUCTION=1 do.
  test.beforeEach(() => test.skip(!process.env.E2E_PRODUCTION, "layout assertions need real Tailwind"))

  test("row 1 has the brand, Squad switcher, player search, sync chip and avatar menu; row 2 has the nav and labelled Mode and Act", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto("/s/squad")
    const header = page.locator("header").first()
    await expect(header.getByRole("link", { name: "FRAGDEX" })).toBeVisible()
    await expect(header.getByRole("button", { name: /Switch Squad/ })).toBeVisible()
    await expect(header.getByRole("button", { name: "Search players" })).toBeVisible()
    await expect(header.getByRole("button", { name: /synced/ })).toBeVisible()
    await expect(header.getByRole("button", { name: "Account menu" })).toBeVisible()
    const mainNav = header.getByRole("navigation", { name: "Main" })
    await expect(mainNav.getByRole("link")).toHaveText(["Home", "Squad", "Compare"])
    await expect(mainNav.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page")
    await expect(header.getByText("Mode", { exact: true })).toBeVisible()
    await expect(header.getByText("Act", { exact: true })).toBeVisible()
    await expect(header.getByRole("combobox", { name: "Mode" })).toBeVisible()
    await expect(header.getByRole("combobox", { name: "Act" })).toBeVisible()
    await expect(page.getByText("isn't endorsed by Riot Games")).toBeVisible()
  })

  test("Compare in the nav opens Compare; the switcher lists the Squad with its role", async ({ page }) => {
    await page.goto("/s/squad")
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Compare" }).click()
    await expect(page).toHaveURL(/\/s\/squad\/compare/)
    await page.getByRole("button", { name: /Switch Squad/ }).click()
    const squadLink = page.getByRole("navigation", { name: "Squads" }).getByRole("link", { name: /Squad/ })
    await expect(squadLink).toHaveAttribute("aria-current", "page")
    await expect(squadLink.getByText("Owner")).toBeVisible()
  })

  test("Mode and Act share the nav row from md up and sit on their own row below md", async ({ page }) => {
    const modeSelect = page.getByRole("combobox", { name: "Mode" })
    const navLink = page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Home" })
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto("/s/squad")
    const wideNavBox = (await navLink.boundingBox())!
    const wideModeBox = (await modeSelect.boundingBox())!
    expect(wideModeBox.y).toBeLessThan(wideNavBox.y + wideNavBox.height) // same row
    await page.setViewportSize({ width: 390, height: 800 })
    const narrowNavBox = (await navLink.boundingBox())!
    const narrowModeBox = (await modeSelect.boundingBox())!
    expect(narrowModeBox.y).toBeGreaterThanOrEqual(narrowNavBox.y + narrowNavBox.height) // own row below the nav
  })

  test("Mode, Act and the brand link are at least 44px tall at 390px", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await page.goto("/s/squad")
    const header = page.locator("header").first()
    for (const control of [header.getByRole("combobox", { name: "Mode" }), header.getByRole("combobox", { name: "Act" }), header.getByRole("link", { name: "FRAGDEX" })]) {
      expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    }
  })

  test("Account and Admin hide Mode and Act, show one nav item and keep the Squad switcher", async ({ page, context }) => {
    readDatabase((db) => seedSignedInUser(db, { token: "e2e-shell-operator", email: "operator@example.test", name: "Shell Operator" }))
    await context.clearCookies()
    await context.addCookies([signedInCookie("e2e-shell-operator")])
    try {
      for (const [path, label] of [["/account", "Account"], ["/admin", "Admin"]]) {
        await page.goto(path)
        const header = page.locator("header").first()
        const mainNav = header.getByRole("navigation", { name: "Main" })
        await expect(mainNav.getByRole("link")).toHaveText([label])
        await expect(mainNav.getByRole("link", { name: label })).toHaveAttribute("aria-current", "page")
        await expect(header.getByRole("combobox", { name: "Mode" })).toHaveCount(0)
        await expect(header.getByRole("combobox", { name: "Act" })).toHaveCount(0)
        await expect(header.getByRole("button", { name: "Account menu" })).toBeVisible()
        await expect(page.getByText("isn't endorsed by Riot Games")).toBeVisible()
      }
    } finally {
      readDatabase((db) => {
        db.delete(sessions).where(eq(sessions.token, "e2e-shell-operator")).run()
        db.delete(users).where(eq(users.email, "operator@example.test")).run() // other specs seed the Operator themselves
      })
    }
  })

  test("Account keeps the Squad switcher and hides Mode and Act for a Squad Member", async ({ page }) => {
    await page.goto("/account")
    const header = page.locator("header").first()
    await expect(header.getByRole("button", { name: "Switch Squad" })).toBeVisible()
    await expect(header.getByRole("combobox", { name: "Mode" })).toHaveCount(0)
    await expect(header.getByRole("navigation", { name: "Main" }).getByRole("link")).toHaveText(["Account"])
  })

  test.describe("no horizontal page overflow", () => {
    for (const width of widths) {
      test(`at ${width}px on Home, Squad, Compare, Profile, Match and Account`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 })
        for (const path of ["/s/squad", "/s/squad/squad", "/s/squad/compare", "/s/squad/p/Player0-1000/overview", "/s/squad/m/0a9df152-8d6f-4f3a-8bd3-65936d63db05", "/account"]) {
          await page.goto(path)
          await expect(page.getByRole("button", { name: "Account menu" })).toBeVisible()
          expect(await page.evaluate(() => document.documentElement.scrollWidth), `${path} at ${width}px`).toBeLessThanOrEqual(width)
        }
      })
    }
  })
})
