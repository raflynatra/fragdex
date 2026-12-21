import { eq } from "drizzle-orm"
import { squadMembers, squads } from "@/db/schema"
import { seedSignedInUser } from "./auth-session"
import { expect, SIGNED_IN_TOKEN, signedInCookie, test } from "./fixtures"
import { readDatabase } from "./harness"

const notFoundText = "This page could not be found"

test("a second User joins by link, is no Owner, and a regenerated link kills the old one", async ({ page, context }) => {
  const signInAs = async (token: string) => {
    await context.clearCookies()
    await context.addCookies([signedInCookie(token)])
  }
  readDatabase((db) => {
    seedSignedInUser(db, { token: "e2e-joiner", email: "joiner@example.test", name: "Joiner" })
    seedSignedInUser(db, { token: "e2e-late", email: "late@example.test", name: "Late Joiner" })
  })

  await page.goto("/s/squad/settings?tab=members")
  await expect(page.getByRole("heading", { name: "Members & Invite" })).toBeVisible()
  await expect(page.getByText("E2E Player")).toBeVisible()
  const inviteInput = page.getByLabel("Anyone with this link can join the Squad once signed in.")
  const oldLink = await inviteInput.inputValue()
  expect(oldLink).toMatch(/\/invite\/[A-Za-z0-9_-]{22}$/)
  const oldPath = new URL(oldLink).pathname

  await signInAs("e2e-joiner")
  await page.goto(oldPath)
  await expect(page).toHaveURL(/\/s\/squad$/)
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
  await page.goto("/s/squad/settings")
  await expect(page.getByText(notFoundText)).toBeVisible()
  await page.goto(oldPath) // already a Member: just lands on Home
  await expect(page).toHaveURL(/\/s\/squad$/)

  await signInAs(SIGNED_IN_TOKEN)
  await page.goto("/s/squad/settings?tab=members")
  await expect(page.getByText("Joiner", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Regenerate" }).click()
  await expect(inviteInput).not.toHaveValue(oldLink)

  await signInAs("e2e-late")
  await page.goto(oldPath)
  await expect(page.getByRole("heading", { name: "This invite is no longer valid" })).toBeVisible()
  await page.goto("/s/squad")
  await expect(page.getByText(notFoundText)).toBeVisible()
})

test.describe("signed out", () => {
  test.use({ isSignedIn: false })

  test("a visitor is sent to sign-in and joined once they are signed in", async ({ page, context }) => {
    const userId = readDatabase((db) => seedSignedInUser(db, { token: "e2e-visitor", email: "visitor@example.test", name: "Visitor" }))
    const invitePath = readDatabase((db) => `/invite/${db.select().from(squads).get()!.inviteToken}`)
    await page.goto(invitePath)
    await expect(page).toHaveURL(new RegExp(`/sign-in\\?next=${encodeURIComponent(invitePath).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`))
    // The OAuth callback leaves a session cookie behind; set one and follow `next` as it would.
    await context.addCookies([signedInCookie("e2e-visitor")])
    await page.goto(new URL(page.url()).searchParams.get("next")!)
    await expect(page).toHaveURL(/\/s\/squad$/)
    expect(readDatabase((db) => db.select().from(squadMembers).where(eq(squadMembers.userId, userId)).get())).toMatchObject({ role: "member" })
  })
})
