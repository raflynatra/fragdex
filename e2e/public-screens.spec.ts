import type { BrowserContext } from "@playwright/test"
import { squadMembers, squads } from "@/db/schema"
import { getOrCreateInviteToken } from "@/db/invites"
import { seedSignedInUser } from "./auth-session"
import { expect, signedInCookie, test } from "./fixtures"
import { readDatabase } from "./harness"

const widths = [390, 768, 1440]
const squadName = "Mixed Case Squad"
const ownerName = "Hidden Owner Name"

async function signInAs(context: BrowserContext, token: string) {
  await context.clearCookies()
  await context.addCookies([signedInCookie(token)])
}

async function expectNoHorizontalOverflow(page: import("@playwright/test").Page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }))
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth)
}

let seededInvitePath: string | undefined

/** A Squad with a distinctly named Owner and an Invite Link; returns the link path. Seeded once per run. */
function seedInvitableSquad() {
  return seededInvitePath ??= readDatabase((db) => {
    const ownerId = seedSignedInUser(db, { token: "e2e-public-owner", email: "public-owner@example.test", name: ownerName })
    const now = Date.now()
    const [squad] = db.insert(squads).values({ name: squadName, slug: "e2e-mixed-case-squad", ownerUserId: ownerId, createdAt: now }).returning({ id: squads.id }).all()
    db.insert(squadMembers).values({ squadId: squad.id, userId: ownerId, role: "owner", joinedAt: now }).run()
    return `/invite/${getOrCreateInviteToken(db, squad.id)}`
  })
}

test.describe("signed out", () => {
  test.use({ isSignedIn: false })

  test("sign-in shows the title, both providers and no error", async ({ page }) => {
    await page.goto("/sign-in")
    await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible()
    await expect(page.getByRole("button", { name: "Continue with Discord" })).toBeVisible()
    await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible()
    await expect(page.getByText(/unverified|cancelled|couldn't sign you in/)).toHaveCount(0) // not role=alert: Next's route announcer has it
  })

  test("sign-in shows the error in the error style", async ({ page }) => {
    await page.goto("/sign-in?error=email_not_verified")
    const signInError = page.getByRole("alert").filter({ hasText: "unverified" })
    await expect(signInError).toBeVisible()
    await expect(signInError).toHaveClass(/text-destructive/)
  })

  test("a valid Invite Link shows only the Squad name, in its own case, and no Join button", async ({ page }) => {
    const invitePath = seedInvitableSquad()
    await page.goto(invitePath)
    await expect(page).toHaveURL(/\/sign-in\?next=/)
    const heading = page.getByRole("heading", { level: 1 })
    await expect(heading).toHaveText(/Sign in to join Mixed Case Squad/i)
    await expect(heading.locator("span")).toHaveText(squadName)
    expect(await heading.locator("span").evaluate((element) => getComputedStyle(element).textTransform)).toBe("none")
    const html = await page.content()
    expect(html).not.toContain(ownerName)
    await expect(page.getByText(/Members|Tracked|Owner/)).toHaveCount(0)
    await expect(page.getByRole("button", { name: /^Join/ })).toHaveCount(0)
  })

  test("a revoked or unknown Invite Link shows plain sign-in, with no Squad and no hint it was invalid", async ({ page }) => {
    seedInvitableSquad()
    await page.goto("/invite/not-a-real-token-123")
    await expect(page).toHaveURL(/\/sign-in\?next=/)
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Sign in$/i)
    const html = await page.content()
    expect(html).not.toContain(squadName)
    expect(html).not.toContain(ownerName)
    expect(html).not.toMatch(/no longer valid/)
  })
})

test("a signed-in visitor on an unknown link sees the invalid screen with no Join button", async ({ page }) => {
  await page.goto("/invite/not-a-real-token-123")
  const heading = page.getByRole("heading", { level: 1, name: "This invite is no longer valid" })
  await expect(heading).toBeVisible()
  await expect(heading).toHaveClass(/text-destructive/)
  await expect(page.getByRole("button", { name: /^Join/ })).toHaveCount(0)
  await expect(page.getByRole("link", { name: "Go to your Squads" })).toBeVisible()
})

test("the picker keeps Squad names in their own case, and a Creator with no Squads sees the create form with its reason", async ({ page, context }) => {
  readDatabase((db) => {
    const id = seedSignedInUser(db, { token: "e2e-picker-many", email: "pickermany@example.test", name: "Picker Many" })
    const now = Date.now()
    const [first, second] = db.insert(squads).values([
      { name: "Friday Five", slug: "e2e-friday-five", ownerUserId: id, createdAt: now },
      { name: "sunday Crew", slug: "e2e-sunday-crew", ownerUserId: id, createdAt: now },
    ]).returning({ id: squads.id }).all()
    db.insert(squadMembers).values([{ squadId: first.id, userId: id, role: "owner", joinedAt: now }, { squadId: second.id, userId: id, role: "member", joinedAt: now + 1 }]).run()
    seedSignedInUser(db, { token: "e2e-picker-creator", email: "pickercreator@example.test", name: "Picker Creator", canCreateSquads: true })
    seedSignedInUser(db, { token: "e2e-picker-none", email: "pickernone@example.test", name: "Picker None" })
  })

  await signInAs(context, "e2e-picker-many")
  await page.goto("/")
  await expect(page.getByRole("heading", { level: 1, name: "Pick a Squad" })).toBeVisible()
  const squadLink = page.getByRole("link", { name: /sunday Crew/ })
  await expect(squadLink).toHaveAttribute("href", "/s/e2e-sunday-crew")
  expect(await squadLink.locator("span").first().evaluate((element) => getComputedStyle(element).textTransform)).toBe("none")

  await signInAs(context, "e2e-picker-none")
  await page.goto("/")
  await expect(page.getByRole("heading", { level: 1, name: "You are not in a Squad yet" })).toBeVisible()

  await signInAs(context, "e2e-picker-creator")
  await page.goto("/")
  await expect(page.getByRole("heading", { level: 1, name: "Create a Squad" })).toBeVisible()
  const createButton = page.getByRole("button", { name: "Create Squad" })
  await expect(createButton).toBeDisabled()
  await expect(createButton).toHaveAccessibleDescription("Enter a Squad name to create it.")
  await page.getByLabel("Squad name").fill("Some Squad")
  await expect(createButton).toBeEnabled()
})

test.describe("layout", () => {
  // Layout needs Tailwind, which the default local webpack dev run does not have (see flows.spec.ts); CI and E2E_PRODUCTION=1 do.
  test.beforeEach(() => test.skip(!process.env.E2E_PRODUCTION, "layout assertions need real Tailwind"))

  for (const width of widths) {
    test(`sign-in, invalid invite and picker have no horizontal overflow at ${width}px`, async ({ page, context }) => {
      await page.setViewportSize({ width, height: 900 })
      await signInAs(context, "e2e-picker-many")
      await page.goto("/")
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
      await expectNoHorizontalOverflow(page)
      await page.goto("/invite/not-a-real-token-123")
      await expect(page.getByRole("heading", { level: 1, name: "This invite is no longer valid" })).toBeVisible()
      await expectNoHorizontalOverflow(page)
      await context.clearCookies()
      await page.goto("/sign-in?error=email_not_verified")
      await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible()
      await expectNoHorizontalOverflow(page)
    })
  }
})
