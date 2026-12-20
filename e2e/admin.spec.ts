import { eq, inArray } from "drizzle-orm"
import { users } from "@/db/schema"
import { E2E_AUTH_ENV } from "./auth-env"
import { seedSignedInUser } from "./auth-session"
import { expect, signedInCookie, test } from "./fixtures"
import { readDatabase } from "./harness"

const graceEmail = "grace-admin@example.test"
const canCreate = () => readDatabase((db) => db.select().from(users).where(eq(users.email, graceEmail)).get()?.canCreateSquads)

// Other specs seed the Operator themselves, so these Users are removed before and after each test.
const removeSeededUsers = () => readDatabase((db) => db.delete(users).where(inArray(users.email, [graceEmail, E2E_AUTH_ENV.OPERATOR_EMAIL])).run())
test.afterEach(removeSeededUsers)

test.beforeEach(async ({ context }) => {
  removeSeededUsers()
  readDatabase((db) => {
    seedSignedInUser(db, { token: "e2e-admin-tabs-operator", email: E2E_AUTH_ENV.OPERATOR_EMAIL, name: "The Operator" })
    seedSignedInUser(db, { token: "e2e-admin-tabs-grace", email: graceEmail, name: "Grace Admin", canCreateSquads: true })
  })
  await context.clearCookies()
  await context.addCookies([signedInCookie("e2e-admin-tabs-operator")])
})

test("Admin shows Users, Squads and Sync health tabs with counts", async ({ page }) => {
  await page.goto("/admin")
  await expect(page.getByRole("heading", { name: "Admin", level: 1 })).toBeVisible()
  for (const label of ["Users", "Squads", "Sync health"]) await expect(page.getByRole("tab", { name: new RegExp(`^${label} \\d+$`) })).toBeVisible()
  await expect(page.getByRole("tab", { name: /^Users/ })).toHaveAttribute("aria-selected", "true")
  const usersTable = page.getByRole("table", { name: "Users" })
  await expect(usersTable.getByText(graceEmail)).toBeVisible()
  await page.getByRole("tab", { name: /^Squads/ }).click()
  await expect(page.getByRole("tab", { name: /^Squads/ })).toHaveAttribute("aria-selected", "true")
  await expect(usersTable).toHaveCount(0)
})

test("Keep in the Revoke confirm changes nothing; Revoke applies", async ({ page }) => {
  await page.goto("/admin")
  const revokeTrigger = page.getByRole("button", { name: "Revoke Squad creation for Grace Admin" })
  await revokeTrigger.click()
  const confirm = page.getByRole("alertdialog")
  await expect(confirm).toBeVisible()
  await confirm.getByRole("button", { name: "Keep" }).click()
  await expect(confirm).toHaveCount(0)
  expect(canCreate()).toBe(true)

  await revokeTrigger.click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Revoke", exact: true }).click()
  await expect(page.getByRole("button", { name: "Allow Squad creation for Grace Admin" })).toBeVisible()
  expect(canCreate()).toBe(false)
})

test("granting applies at once, with no confirm", async ({ page }) => {
  readDatabase((db) => db.update(users).set({ canCreateSquads: false }).where(eq(users.email, graceEmail)).run())
  await page.goto("/admin")
  await page.getByRole("button", { name: "Allow Squad creation for Grace Admin" }).click()
  await expect(page.getByRole("button", { name: "Revoke Squad creation for Grace Admin" })).toBeVisible()
  await expect(page.getByRole("alertdialog")).toHaveCount(0)
  expect(canCreate()).toBe(true)
})

test("a non-Operator gets not found", async ({ page, context }) => {
  await context.clearCookies()
  await context.addCookies([signedInCookie("e2e-admin-tabs-grace")])
  await page.goto("/admin")
  await expect(page.getByText("This page could not be found")).toBeVisible()
})

test.describe("layout", () => {
  test.beforeEach(() => test.skip(!process.env.E2E_PRODUCTION, "layout assertions need real Tailwind"))
  for (const width of [390, 768, 1440]) {
    test(`no horizontal overflow at ${width}px, 44px targets below md`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto("/admin")
      await expect(page.getByRole("table", { name: "Users" })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      if (width < 768) {
        for (const control of [page.getByRole("tab", { name: /^Users/ }), page.getByRole("button", { name: "Revoke Squad creation for Grace Admin" })]) {
          expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44)
        }
      }
      if (width < 640) await expect(page.getByRole("button", { name: "Show more stats for Grace Admin" })).toBeVisible()
      else await expect(page.getByRole("button", { name: /Show more stats/ })).toHaveCount(0)
    })
  }
})
