import { eq, inArray } from "drizzle-orm"
import type { Page } from "@playwright/test"
import { squadApiKeys, squads, syncJobs, users } from "@/db/schema"
import { E2E_AUTH_ENV } from "./auth-env"
import { seedSignedInUser } from "./auth-session"
import { expect, signedInCookie, test } from "./fixtures"
import { readDatabase } from "./harness"

const graceEmail = "grace-admin@example.test"
const canCreate = () => readDatabase((db) => db.select().from(users).where(eq(users.email, graceEmail)).get()?.canCreateSquads)

// Other specs seed the Operator themselves, so these Users are removed before and after each test.
const removeSeededUsers = () => readDatabase((db) => db.delete(users).where(inArray(users.email, [graceEmail, E2E_AUTH_ENV.OPERATOR_EMAIL])).run())
const attentionSquadName = "E2E Attention Squad"
const removeAttentionData = () => readDatabase((db) => {
  db.delete(syncJobs).where(eq(syncJobs.error, "e2e boom")).run()
  db.delete(squads).where(eq(squads.name, attentionSquadName)).run() // the key row goes with it (cascade)
})
test.afterEach(() => { removeAttentionData(); removeSeededUsers() }) // the Squad first: it is owned by a seeded User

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
  for (const label of ["Users", "Squads", "Sync health"]) await expect(page.getByRole("link", { name: new RegExp(`^${label} \\d+( needs attention)?$`) })).toBeVisible()
  await expect(page.getByRole("link", { name: /^Users/ })).toHaveAttribute("aria-current", "page")
  const usersTable = page.getByRole("table", { name: "Users" })
  await expect(usersTable.getByText(graceEmail)).toBeVisible()
  await page.getByRole("link", { name: /^Squads/ }).click()
  await expect(page.getByRole("link", { name: /^Squads/ })).toHaveAttribute("aria-current", "page")
  await expect(usersTable).toHaveCount(0)
})

function seedAttention() {
  readDatabase((db) => {
    const { id } = db.insert(squads).values({ name: attentionSquadName, slug: "e2e-attention", ownerUserId: db.select({ id: users.id }).from(users).where(eq(users.email, graceEmail)).get()!.id, createdAt: Date.now() }).returning({ id: squads.id }).get()
    db.insert(squadApiKeys).values({ squadId: id, ciphertext: "x", iv: "x", authTag: "x", last4: "wxyz", status: "invalid", lastError: "Key rejected by HenrikDev" }).run()
    db.insert(syncJobs).values({ kind: "sync", status: "failed", error: "e2e boom", createdAt: Date.now(), finishedAt: Date.now() }).run()
  })
}

test("Needs attention banner, tab dots, Squads and Sync health content", async ({ page }) => {
  seedAttention()
  await page.goto("/admin")
  const banner = page.getByRole("region", { name: "Needs attention" })
  await expect(banner).toContainText(attentionSquadName)
  await expect(banner).toContainText("API Key invalid")
  await expect(banner).toContainText("no Squad")
  await expect(banner).toContainText(`Needs attention (${await banner.getByRole("listitem").count()})`)
  await expect(banner.getByRole("list")).toHaveCSS("list-style-type", process.env.E2E_PRODUCTION ? "disc" : /.*/)
  await expect(page.getByRole("link", { name: /^Users/ }).getByTestId("tab-attention-dot")).toHaveCount(0)
  await expect(page.getByRole("link", { name: /^Squads/ }).getByTestId("tab-attention-dot")).toHaveCount(1)
  await expect(page.getByRole("link", { name: /^Sync health/ }).getByTestId("tab-attention-dot")).toHaveCount(1)
  await page.getByRole("link", { name: /^Squads/ }).click()
  const squadsTable = page.getByRole("table", { name: "Squads" })
  const attentionRow = squadsTable.getByRole("row", { name: new RegExp(attentionSquadName) })
  await expect(attentionRow).toContainText("Grace Admin")
  await expect(attentionRow).toContainText("invalid")
  await expect(attentionRow).toContainText("wxyz")
  if (process.env.E2E_PRODUCTION) { // styled only there: text in an expanded row is Inter, numbers are mono
    await page.setViewportSize({ width: 390, height: 900 })
    await attentionRow.getByRole("button", { name: /^Show more stats/ }).click()
    const valueOf = (label: string) => attentionRow.locator("dl > div").filter({ has: page.getByText(label, { exact: true }) }).locator("dd")
    for (const label of ["Owner", "Key reason"]) await expect(valueOf(label)).not.toHaveCSS("font-family", /mono/i)
    await expect(valueOf("Members")).toHaveCSS("font-family", /mono/i)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    await page.setViewportSize({ width: 1280, height: 720 })
  }
  await page.getByRole("link", { name: /^Sync health/ }).click()
  await expect(page.getByText("Last successful sync:")).toBeVisible()
  await expect(page.getByRole("table", { name: "Recent jobs" }).getByText("e2e boom")).toBeVisible()
  await expect(page.getByRole("table", { name: "Recent jobs" }).getByText("All Squads").first()).toBeVisible()
})

const creatorSwitch = (page: Page) => page.getByRole("switch", { name: "Can create Squads: Grace Admin" })
const creatorLabel = (page: Page) => page.getByRole("row", { name: /Grace Admin/ }).getByTestId("creator-label")

test("switching off then Keep changes nothing", async ({ page }) => {
  await page.goto("/admin")
  await expect(creatorSwitch(page)).toHaveAttribute("aria-checked", "true")
  await creatorSwitch(page).click()
  const confirm = page.getByRole("alertdialog")
  await expect(confirm).toBeVisible()
  await confirm.getByRole("button", { name: "Keep" }).click()
  await expect(confirm).toHaveCount(0)
  await expect(creatorSwitch(page)).toHaveAttribute("aria-checked", "true")
  expect(canCreate()).toBe(true)
})

test("switching off then Revoke applies", async ({ page }) => {
  await page.goto("/admin")
  await creatorSwitch(page).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Revoke", exact: true }).click()
  await expect(creatorSwitch(page)).toHaveAttribute("aria-checked", "false")
  await expect(creatorLabel(page)).toHaveText("Not a Creator")
  expect(canCreate()).toBe(false)
})

test("switching on applies at once, with no confirm", async ({ page }) => {
  readDatabase((db) => db.update(users).set({ canCreateSquads: false }).where(eq(users.email, graceEmail)).run())
  await page.goto("/admin")
  await creatorSwitch(page).click()
  await expect(creatorSwitch(page)).toHaveAttribute("aria-checked", "true")
  await expect(creatorLabel(page)).toHaveText("Creator")
  await expect(page.getByRole("alertdialog")).toHaveCount(0)
  expect(canCreate()).toBe(true)
})

test("tabs are ?tab= links and an unknown tab falls back to Users", async ({ page }) => {
  await page.goto("/admin?tab=sync-health")
  await expect(page.getByRole("link", { name: /^Sync health/ })).toHaveAttribute("aria-current", "page")
  await expect(page.getByText("Last successful sync:")).toBeVisible()
  await expect(page.getByRole("table", { name: "Users" })).toHaveCount(0)
  await page.goto("/admin?tab=bogus")
  await expect(page.getByRole("link", { name: /^Users/ })).toHaveAttribute("aria-current", "page")
  await expect(page.getByRole("table", { name: "Users" })).toBeVisible()
  await expect(page.getByRole("link", { name: /^Squads/ })).not.toHaveAttribute("aria-current", "page")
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
        expect((await page.getByRole("link", { name: /^Users/ }).boundingBox())!.height).toBeGreaterThanOrEqual(44)
        // The switch's hit area is wider than its track: a point 20px above its centre still lands on it.
        const switchBox = (await creatorSwitch(page).boundingBox())!
        const isHitAboveTrack = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('[role="switch"]') !== null, { x: switchBox.x + switchBox.width / 2, y: switchBox.y + switchBox.height / 2 - 20 })
        expect(isHitAboveTrack).toBe(true)
      }
      {
        // The label stays inside its column cell.
        const labelBox = (await creatorLabel(page).boundingBox())!
        const cellBox = (await creatorLabel(page).locator("xpath=ancestor::*[@role='cell'][1]").boundingBox())!
        expect(labelBox.x + labelBox.width).toBeLessThanOrEqual(cellBox.x + cellBox.width)
        expect(await creatorLabel(page).evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
        if (process.env.E2E_SHOT_DIR) await page.screenshot({ path: `${process.env.E2E_SHOT_DIR}/label-${width}.png` })
      }
      const email = page.getByRole("table", { name: "Users" }).getByText(graceEmail)
      expect(await email.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
      if (width < 640) await expect(page.getByRole("button", { name: "Show more stats for Grace Admin" })).toBeVisible()
      else await expect(page.getByRole("button", { name: /Show more stats/ })).toHaveCount(0)
    })
  }
})
