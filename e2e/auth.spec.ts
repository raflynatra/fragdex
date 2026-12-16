import { eq } from "drizzle-orm"
import { sessions } from "@/db/schema"
import { seedSignedInUser } from "./auth-session"
import { expect, SIGNED_IN_TOKEN, signedInCookie, test } from "./fixtures"
import { readDatabase } from "./harness"

test.describe("signed out", () => {
  test.use({ isSignedIn: false })

  test("any page redirects to sign-in and the original URL round-trips through `next`", async ({ page, context }) => {
    await page.goto("/squad?mode=competitive")
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fsquad%3Fmode%3Dcompetitive$/)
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
    await page.goto("/squad")
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fsquad$/)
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
  await page.goto("/squad")
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fsquad$/)
})
