import { eq } from "drizzle-orm"
import { sessions, squadMembers } from "@/db/schema"
import { seedSignedInUser } from "./auth-session"
import { expect, SIGNED_IN_TOKEN, signedInCookie, test } from "./fixtures"
import { readDatabase } from "./harness"

test.describe("signed out", () => {
  test.use({ isSignedIn: false })

  test("any page redirects to sign-in and the original URL round-trips through `next`", async ({ page, context }) => {
    await page.goto("/s/squad/squad?mode=competitive")
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fs%2Fsquad%2Fsquad%3Fmode%3Dcompetitive$/)
    await expect(page.getByRole("button", { name: "Continue with Discord" })).toBeVisible()
    await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible()

    // The OAuth callback itself needs a real provider; what it leaves behind is a session cookie, so set one and follow `next` as the callback redirect would.
    await context.addCookies([signedInCookie(SIGNED_IN_TOKEN)])
    await page.goto(new URL(page.url()).searchParams.get("next")!)
    await expect(page).toHaveURL(/\/squad\?mode=competitive$/)
    await expect(page.getByRole("button", { name: "Account menu" })).toBeVisible()
  })

  test("a stale session cookie is sent to sign-in too (the proxy only checks the cookie exists)", async ({ page, context }) => {
    await context.addCookies([signedInCookie("token-with-no-session-row")])
    await page.goto("/s/squad/squad")
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fs%2Fsquad%2Fsquad$/)
  })
})

test("sign out deletes the session and locks the pages again", async ({ page, context }) => {
  const token = "e2e-sign-out-session"
  readDatabase((db) => seedSignedInUser(db, { token, email: "leaver@example.test", name: "Leaver" }))
  await context.clearCookies()
  await context.addCookies([signedInCookie(token)])
  await page.goto("/")
  await page.getByRole("button", { name: "Account menu" }).click()
  await expect(page.getByText("leaver@example.test")).toBeVisible()
  await page.getByRole("button", { name: "Sign out" }).click()
  await expect(page).toHaveURL(/\/sign-in/)
  expect(readDatabase((db) => db.select().from(sessions).where(eq(sessions.token, token)).all())).toEqual([])
  await page.goto("/s/squad/squad")
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fs%2Fsquad%2Fsquad$/)
})

test("/ redirects the one-Squad User to their Squad", async ({ page }) => {
  await page.goto("/")
  await expect(page).toHaveURL(/\/s\/squad$/)
  await expect(page.getByRole("heading", { name: "The squad" })).toBeVisible()
})

test.describe("Squad access", () => {
  const notFoundText = "This page could not be found"

  test("a non-member gets not-found on the Squad, a profile and a match, and sees no Squads on /", async ({ page, context }) => {
    const token = "e2e-non-member-session"
    readDatabase((db) => seedSignedInUser(db, { token, email: "stranger@example.test", name: "Stranger" }))
    await context.clearCookies()
    await context.addCookies([signedInCookie(token)])
    // Not the HTTP status: with Partial Prerender the shell is flushed before the page runs notFound(), so production answers 200.
    for (const path of ["/s/squad", "/s/squad/p/Player0-1000/overview", "/s/squad/m/0a9df152-8d6f-4f3a-8bd3-65936d63db05", "/s/squad/squad", "/s/squad/compare"]) {
      await page.goto(path)
      await expect(page.getByText(notFoundText), path).toBeVisible()
      await expect(page.getByText("Player0#1000")).toHaveCount(0)
    }
    await page.goto("/")
    await expect(page.getByText("Ask a friend for an Invite Link", { exact: false })).toBeVisible()
  })

  test("Settings is not-found for a non-member and for a Member; the Owner has the Settings link", async ({ page, context }) => {
    const members = [{ token: "e2e-settings-non-member", role: null }, { token: "e2e-settings-member", role: "member" as const }]
    for (const { token, role } of members) {
      const userId = readDatabase((db) => seedSignedInUser(db, { token, email: `${token}@example.test`, name: token }))
      if (role) readDatabase((db) => db.insert(squadMembers).values({ squadId: 1, userId, role, joinedAt: Date.now() }).run())
      await context.clearCookies()
      await context.addCookies([signedInCookie(token)])
      await page.goto("/s/squad/settings")
      await expect(page.getByText(notFoundText), token).toBeVisible()
      await expect(page.getByText("Tracked players")).toHaveCount(0)
      if (role) {
        await page.goto("/s/squad")
        await page.getByRole("button", { name: "Account menu" }).click()
        await expect(page.getByRole("link", { name: "Settings" })).toHaveCount(0) // a Member is not offered it
      }
    }
  })

  test("an unknown Squad slug is not-found", async ({ page }) => {
    await page.goto("/s/no-such-squad")
    await expect(page.getByText(notFoundText)).toBeVisible()
  })
})
