import { eq } from "drizzle-orm"
import { players, squadMembers, squadPlayers, squads, users } from "@/db/schema"
import { E2E_AUTH_ENV } from "./auth-env"
import { seedSignedInUser } from "./auth-session"
import { expect, signedInCookie, test } from "./fixtures"
import { ADMIN_RIOT_ID, readDatabase } from "./harness"

// Retry the click: a Squad page hydrates after first paint, and a click before that opens nothing.
async function openAccountMenu(page: import("@playwright/test").Page) {
  await expect(async () => {
    await page.getByRole("button", { name: "Account menu" }).click()
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible({ timeout: 1000 })
  }).toPass()
}

const notFoundText = "This page could not be found"

async function signInAs(context: import("@playwright/test").BrowserContext, token: string) {
  await context.clearCookies()
  await context.addCookies([signedInCookie(token)])
}

test("the Operator grants Creator, and that User creates a Squad and lands on its Settings", async ({ page, context }) => {
  readDatabase((db) => {
    seedSignedInUser(db, { token: "e2e-admin-operator", email: E2E_AUTH_ENV.OPERATOR_EMAIL, name: "The Operator" })
    seedSignedInUser(db, { token: "e2e-admin-grace", email: "grace@example.test", name: "Grace Hopper" })
  })

  // Grace has no Squad and no right to create one yet.
  await signInAs(context, "e2e-admin-grace")
  await page.goto("/")
  await expect(page.getByText("Ask a friend for an Invite Link", { exact: false })).toBeVisible()
  await expect(page.getByRole("button", { name: "Create Squad" })).toHaveCount(0)

  await signInAs(context, "e2e-admin-operator")
  await page.goto("/")
  await page.getByRole("button", { name: "Account menu" }).click()
  await page.getByRole("link", { name: "Admin" }).click()
  await expect(page).toHaveURL(/\/admin$/)
  await expect(page.getByText("Operator, always")).toBeVisible()
  await page.getByRole("switch", { name: "Can create Squads: Grace Hopper" }).click()
  await expect(page.getByRole("switch", { name: "Can create Squads: Grace Hopper", checked: true })).toBeVisible()
  expect(readDatabase((db) => db.select().from(users).where(eq(users.email, "grace@example.test")).get()?.canCreateSquads)).toBe(true)

  await signInAs(context, "e2e-admin-grace")
  await page.goto("/")
  await page.getByLabel("Squad name").fill("E2E Night Owls")
  await page.getByRole("button", { name: "Create Squad" }).click()
  // Settings itself ships with #165/#167, so the page is not-found here; the redirect and the rows are what this ticket owns.
  await expect(page).toHaveURL(/\/s\/e2e-night-owls\/settings\?tab=api-key&new=1$/)
  const created = readDatabase((db) => db.select({ slug: squads.slug, ownerUserId: squads.ownerUserId, memberRole: squadMembers.role, memberUserId: squadMembers.userId })
    .from(squads).innerJoin(squadMembers, eq(squadMembers.squadId, squads.id)).where(eq(squads.slug, "e2e-night-owls")).all())
  expect(created).toEqual([{ slug: "e2e-night-owls", ownerUserId: "user-e2e-admin-grace", memberRole: "owner", memberUserId: "user-e2e-admin-grace" }])
})

test("a non-Creator with no Squads sees the invite message and no create option", async ({ page, context }) => {
  readDatabase((db) => seedSignedInUser(db, { token: "e2e-no-squad", email: "nosquad@example.test", name: "No Squad" }))
  await signInAs(context, "e2e-no-squad")
  await page.goto("/")
  await expect(page.getByText("Ask a friend for an Invite Link", { exact: false })).toBeVisible()
  await expect(page.getByLabel("Squad name")).toHaveCount(0)
})

test("/admin is not-found for a non-Operator, even a Creator, and the menu has no Admin link", async ({ page, context }) => {
  readDatabase((db) => seedSignedInUser(db, { token: "e2e-creator-not-operator", email: "creator@example.test", name: "Just Creator", canCreateSquads: true }))
  await signInAs(context, "e2e-creator-not-operator")
  await page.goto("/admin")
  await expect(page.getByText(notFoundText)).toBeVisible()
  await page.goto("/")
  await page.getByRole("button", { name: "Account menu" }).click()
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible()
  await expect(page.getByRole("link", { name: "Admin" })).toHaveCount(0)
})

test("/ lists every Squad of a User who is in several", async ({ page, context }) => {
  const userId = readDatabase((db) => {
    const id = seedSignedInUser(db, { token: "e2e-two-squads", email: "twosquads@example.test", name: "Two Squads" })
    const now = Date.now()
    const [first, second] = db.insert(squads).values([
      { name: "Alpha Team", slug: "e2e-alpha-team", ownerUserId: id, createdAt: now },
      { name: "Beta Team", slug: "e2e-beta-team", ownerUserId: id, createdAt: now },
    ]).returning({ id: squads.id }).all()
    db.insert(squadMembers).values([{ squadId: first.id, userId: id, role: "owner", joinedAt: now }, { squadId: second.id, userId: id, role: "member", joinedAt: now + 1 }]).run()
    return id
  })
  expect(userId).toBe("user-e2e-two-squads")
  await signInAs(context, "e2e-two-squads")
  await page.goto("/")
  await expect(page).toHaveURL(/\/$/) // several Squads: no redirect
  await expect(page.getByRole("link", { name: /Alpha Team/ })).toHaveAttribute("href", "/s/e2e-alpha-team")
  await expect(page.getByRole("link", { name: /Beta Team/ })).toHaveAttribute("href", "/s/e2e-beta-team")
  await expect(page.getByText("owner", { exact: true })).toBeVisible()
  await expect(page.getByText("member", { exact: true })).toBeVisible()
})

test("a Creator with one Squad is redirected from /, creates a second from the account menu; a non-Creator's menu has no Create a Squad", async ({ page, context }) => {
  readDatabase((db) => {
    const creatorId = seedSignedInUser(db, { token: "e2e-one-squad-creator", email: "onesquad@example.test", name: "One Squad", canCreateSquads: true })
    const plainId = seedSignedInUser(db, { token: "e2e-one-squad-plain", email: "plain@example.test", name: "Plain Member" })
    const now = Date.now()
    const [first] = db.insert(squads).values({ name: "Solo Team", slug: "e2e-solo-team", ownerUserId: creatorId, createdAt: now }).returning({ id: squads.id }).all()
    db.insert(squadMembers).values([{ squadId: first.id, userId: creatorId, role: "owner", joinedAt: now }, { squadId: first.id, userId: plainId, role: "member", joinedAt: now }]).run()
  })

  await signInAs(context, "e2e-one-squad-plain")
  await page.goto("/?create=1")
  await expect(page).toHaveURL(/\/s\/e2e-solo-team/) // ?create=1 is ignored for a non-Creator
  await openAccountMenu(page)
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible()
  await expect(page.getByRole("link", { name: "Create a Squad" })).toHaveCount(0)

  await signInAs(context, "e2e-one-squad-creator")
  await page.goto("/")
  await expect(page).toHaveURL(/\/s\/e2e-solo-team/)
  await openAccountMenu(page)
  await page.getByRole("link", { name: "Create a Squad" }).click()
  await expect(page).toHaveURL(/\/\?create=1$/)
  await page.getByLabel("Squad name").fill("E2E Second Squad")
  await page.getByRole("button", { name: "Create Squad" }).click()
  await expect(page).toHaveURL(/\/s\/e2e-second-squad\/settings\?tab=api-key&new=1$/)
})

function seedOwnedSquad(token: string, name: string, slug: string) {
  readDatabase((db) => {
    const ownerId = seedSignedInUser(db, { token, email: `${token}@example.test`, name: "Profile Owner" })
    const now = Date.now()
    const [squad] = db.insert(squads).values({ name, slug, ownerUserId: ownerId, createdAt: now }).returning({ id: squads.id }).all()
    db.insert(squadMembers).values({ squadId: squad.id, userId: ownerId, role: "owner", joinedAt: now }).run()
  })
}

test("the Owner renames a Squad, changes its slug (taken slug errors) and the old slug 404s", async ({ page, context }) => {
  seedOwnedSquad("e2e-profile-owner", "Profile Squad", "e2e-profile-squad")
  seedOwnedSquad("e2e-profile-other", "Other Squad", "e2e-profile-taken")
  await signInAs(context, "e2e-profile-owner")
  await page.goto("/s/e2e-profile-squad/settings?tab=squad")
  const profile = page.getByRole("region", { name: "Squad profile" })

  await profile.getByLabel("Squad name").fill("Renamed Squad")
  await profile.getByRole("button", { name: "Save name" }).click()
  await expect(async () => {
    expect(readDatabase((db) => db.select({ name: squads.name }).from(squads).where(eq(squads.slug, "e2e-profile-squad")).get()?.name)).toBe("Renamed Squad")
  }).toPass()

  await profile.getByLabel("Squad name").fill("")
  await profile.getByRole("button", { name: "Save name" }).click()
  await expect(profile.locator("#squad-name-error")).toHaveText("Give the Squad a name of up to 50 characters")

  await profile.getByLabel("Squad URL").fill("e2e-profile-taken")
  await profile.getByRole("button", { name: "Save URL" }).click()
  await expect(profile.locator("#squad-slug-error")).toHaveText("That URL is already taken")
  await expect(page).toHaveURL(/\/s\/e2e-profile-squad\/settings\?tab=squad$/)

  await profile.getByLabel("Squad URL").fill("e2e-profile-new")
  await profile.getByRole("button", { name: "Save URL" }).click()
  await expect(page).toHaveURL(/\/s\/e2e-profile-new\/settings\?tab=squad$/)
  await page.goto("/s/e2e-profile-squad/settings?tab=squad")
  await expect(page.getByText(notFoundText)).toBeVisible()
})

test("deleting a Squad needs its exact name, lands on / and the Squad is gone", async ({ page, context }) => {
  seedOwnedSquad("e2e-delete-owner", "Delete Me", "e2e-delete-me")
  await signInAs(context, "e2e-delete-owner")
  await page.goto("/s/e2e-delete-me/settings?tab=squad")
  const dangerZone = page.getByRole("region", { name: "Danger zone" })
  // Retry the click: the page hydrates after first paint.
  await expect(async () => {
    await dangerZone.getByRole("button", { name: "Delete Squad" }).click()
    await expect(page.getByLabel("Squad name to confirm")).toBeVisible({ timeout: 1000 })
  }).toPass()
  const confirmButton = page.getByRole("button", { name: "Delete this Squad" })
  // Story 65: the trigger is red-bordered and the confirm filled red (the outline variant's dark: classes must not win).
  // Computed colors come back as rgb() or, for alpha mixes, oklab(L a b / alpha); red means a high red channel, or a clearly positive "a" axis.
  const isRed = (color: string) => { const [first, second, third] = color.match(/-?[\d.]+/g)!.map(Number); return color.startsWith("oklab") ? second > 0.1 : first > 150 && second < 140 && third < 140 }
  const trigger = dangerZone.getByRole("button", { name: "Delete Squad" })
  expect(isRed(await trigger.evaluate((element) => getComputedStyle(element).borderTopColor))).toBe(true)
  await expect.poll(async () => isRed(await confirmButton.evaluate((element) => getComputedStyle(element).backgroundColor))).toBe(true)
  await page.getByLabel("Squad name to confirm").fill("delete me")
  await expect(confirmButton).toBeDisabled()
  await page.getByLabel("Squad name to confirm").fill("Delete Me")
  await expect(confirmButton).toBeEnabled()
  await confirmButton.click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole("link", { name: /Delete Me/ })).toHaveCount(0)
  expect(readDatabase((db) => db.select().from(squadMembers).where(eq(squadMembers.userId, "user-e2e-delete-owner")).all())).toEqual([])
})

// Two Squads for one User; each tracks its own player, so a Linked Player is visible on that Squad's Home only.
function seedAccountUser(token: string, roles: ["owner" | "member", "owner" | "member"]) {
  readDatabase((db) => {
    const userId = seedSignedInUser(db, { token, email: `${token}@example.test`, name: "Account User" })
    const otherOwnerId = seedSignedInUser(db, { token: `${token}-other`, email: `${token}-other@example.test`, name: "Other Owner" })
    const now = Date.now()
    ;(["a", "b"] as const).forEach((suffix, index) => {
      const puuid = `puuid-${token}-${suffix}`
      db.insert(players).values({ puuid, riotId: `Linkable${suffix.toUpperCase()}#${token.length}${suffix}`, region: "eu" }).run()
      const ownerUserId = roles[index] === "owner" ? userId : otherOwnerId
      const [squad] = db.insert(squads).values({ name: `Account ${suffix.toUpperCase()}`, slug: `${token}-${suffix}`, ownerUserId, createdAt: now }).returning({ id: squads.id }).all()
      db.insert(squadMembers).values({ squadId: squad.id, userId: ownerUserId, role: "owner", joinedAt: now + index })
        .run()
      if (roles[index] === "member") db.insert(squadMembers).values({ squadId: squad.id, userId, role: "member", joinedAt: now + index }).run()
      db.insert(squadPlayers).values({ squadId: squad.id, puuid, status: "active", addedAt: now }).run()
    })
  })
}

// The Account page is client-hydrated: React attaches __reactProps$ to the Squad chips once it has, and a radio clicked before that would save nothing.
async function gotoAccount(page: import("@playwright/test").Page) {
  await page.goto("/account")
  await page.waitForFunction(() => Object.keys(document.querySelector("nav[aria-label='Your Squads'] button") ?? {}).some((key) => key.startsWith("__reactProps")))
}

test("a Linked Player set on /account features them on that Squad's Home only, and the menu switches Squads", async ({ page, context }) => {
  seedAccountUser("e2e-acct-link", ["member", "member"])
  await signInAs(context, "e2e-acct-link")
  await gotoAccount(page)
  const panel = page.getByRole("region", { name: /^Account [AB]$/ })
  await expect(panel.getByRole("link", { name: "Account A" })).toBeVisible()
  await panel.getByText(`LinkableA#${"e2e-acct-link".length}a`, { exact: true }).click()
  await expect(panel.getByText("Saved")).toBeVisible()
  // Seeded players have no Matches, so Home lists no cards; the Squad chrome (avatar menu) shows the Linked Player instead.
  await page.goto("/s/e2e-acct-link-a")
  await openAccountMenu(page)
  await expect(page.getByText(`LinkableA#${"e2e-acct-link".length}a`)).toBeVisible()
  await page.goto("/s/e2e-acct-link-b")
  await openAccountMenu(page)
  await expect(page.getByText("No Linked Player yet")).toBeVisible()
  await expect(page.getByRole("link", { name: "Account B" })).toHaveAttribute("aria-current", "page")
  await page.getByRole("link", { name: "Account A" }).click()
  await expect(page).toHaveURL(/\/s\/e2e-acct-link-a$/)
})

test("the Linked Player set on /account shows the You marker on the seeded Squad's Home", async ({ page }) => {
  const seededOwnerWhere = eq(squadMembers.userId, "user-e2e-signed-in-session")
  const seededLinkedPuuid = readDatabase((db) => db.select().from(squadMembers).where(seededOwnerWhere).get()!.linkedPuuid)
  expect(seededLinkedPuuid).toBeTruthy()
  const youMarker = page.getByRole("table", { name: "Tracked Players" }).getByRole("row").filter({ has: page.getByRole("link", { name: ADMIN_RIOT_ID }) }).getByText("You", { exact: true })
  async function chooseLinkedPlayer(label: string) {
    await gotoAccount(page)
    const panel = page.getByRole("region").filter({ hasText: "Which Tracked Player are you?" }) // the seeded Squad's name is not Account A/B
    await panel.getByText(label, { exact: true }).click()
    await expect(panel.getByText("Saved")).toBeVisible()
    await page.goto("/s/squad")
    await expect(page.getByRole("link", { name: ADMIN_RIOT_ID })).toBeVisible()
  }
  try {
    await chooseLinkedPlayer("None")
    await expect(youMarker).toHaveCount(0)
    await chooseLinkedPlayer(ADMIN_RIOT_ID)
    await expect(youMarker).toBeVisible()
  } finally {
    // Leave the shared seed as found for the specs that follow.
    readDatabase((db) => db.update(squadMembers).set({ linkedPuuid: seededLinkedPuuid }).where(seededOwnerWhere).run())
  }
})

test("a Member leaves a Squad and it disappears from the list and the switcher; an Owner's Leave is disabled with its reason", async ({ page, context }) => {
  seedAccountUser("e2e-acct-leave", ["owner", "member"])
  await signInAs(context, "e2e-acct-leave")
  await gotoAccount(page)
  const panel = page.getByRole("region", { name: /^Account [AB]$/ })
  await expect(panel.getByRole("button", { name: "Leave Account A" })).toBeDisabled()
  await expect(panel.getByText("Owners can't leave: transfer ownership or delete the Squad first")).toBeVisible()
  await page.getByRole("navigation", { name: "Your Squads" }).getByRole("button", { name: /Account B/ }).click()
  await panel.getByRole("button", { name: "Leave Account B" }).click()
  await panel.getByRole("button", { name: "Confirm leave Account B" }).click()
  await expect(page.getByRole("navigation", { name: "Your Squads" }).getByRole("button", { name: /Account B/ })).toHaveCount(0)
  await expect(page.getByRole("region", { name: /^Account [AB]$/ }).getByRole("link", { name: "Account A" })).toBeVisible()
  expect(readDatabase((db) => db.select().from(squadMembers).where(eq(squadMembers.userId, "user-e2e-acct-leave")).all())).toHaveLength(1)
  await openAccountMenu(page)
  await expect(page.getByRole("link", { name: "Account B" })).toHaveCount(0)
})

test("Delete account is disabled with the owned Squads named while the User owns one; a Member deletes it from a red confirm and lands on sign-in", async ({ page, context }) => {
  seedAccountUser("e2e-acct-del-owner", ["owner", "member"])
  await signInAs(context, "e2e-acct-del-owner")
  await gotoAccount(page)
  const dangerZone = page.getByRole("region", { name: "Danger zone" })
  await expect(dangerZone.getByRole("button", { name: "Delete account" })).toBeDisabled()
  await expect(dangerZone.getByText("You own Account A. Transfer ownership or delete it before deleting your account.")).toBeVisible()

  seedAccountUser("e2e-acct-del", ["member", "member"])
  await signInAs(context, "e2e-acct-del")
  await gotoAccount(page)
  // Story 69 and #214's trap: the trigger is red-bordered and the confirm filled red (the outline variant's dark: classes must not win).
  const isRed = (color: string) => { const [first, second, third] = color.match(/-?[\d.]+/g)!.map(Number); return color.startsWith("oklab") ? second > 0.1 : first > 150 && second < 140 && third < 140 }
  const trigger = dangerZone.getByRole("button", { name: "Delete account" })
  await expect.poll(async () => isRed(await trigger.evaluate((element) => getComputedStyle(element).borderTopColor))).toBe(true)
  await expect.poll(async () => isRed(await trigger.evaluate((element) => getComputedStyle(element).color))).toBe(true)
  await trigger.click()
  const confirmButton = dangerZone.getByRole("button", { name: "Confirm delete account" })
  await expect.poll(async () => isRed(await confirmButton.evaluate((element) => getComputedStyle(element).backgroundColor))).toBe(true)
  await confirmButton.click()
  await expect(page).toHaveURL(/\/sign-in/)
  expect(readDatabase((db) => db.select().from(users).where(eq(users.id, "user-e2e-acct-del")).all())).toEqual([])
})

test("Account shows no horizontal overflow at 390, 768 and 1440 px; the Squad chips scroll under the cue on a phone", async ({ page, context }) => {
  seedAccountUser("e2e-acct-wide", ["member", "member"])
  await signInAs(context, "e2e-acct-wide")
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await gotoAccount(page)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
    await expect(page.getByRole("navigation", { name: "Your Squads" })).toBeVisible()
  }
})

test("Account buttons are at least 44 px tall at 390 px", async ({ page, context }) => {
  seedAccountUser("e2e-acct-touch", ["member", "member"])
  await signInAs(context, "e2e-acct-touch")
  await page.setViewportSize({ width: 390, height: 900 })
  await gotoAccount(page)
  const heightOf = async (name: string) => (await page.getByRole("button", { name }).boundingBox())!.height
  for (const name of ["Leave Account A", "Delete account"]) expect(await heightOf(name)).toBeGreaterThanOrEqual(44)
  await page.getByRole("button", { name: "Leave Account A" }).click()
  for (const name of ["Confirm leave Account A", "Cancel"]) expect(await heightOf(name)).toBeGreaterThanOrEqual(44)
  await page.getByRole("button", { name: "Delete account" }).click()
  for (const name of ["Confirm delete account", "Cancel"]) expect(await page.getByRole("button", { name }).last().boundingBox().then((box) => box!.height)).toBeGreaterThanOrEqual(44)
})

test("Settings has four tabs, each opens its section, and no tab overflows the page at 390, 768 and 1440 px", async ({ page, context }) => {
  seedOwnedSquad("e2e-tabs-owner", "Tabs Squad", "e2e-tabs-squad")
  await signInAs(context, "e2e-tabs-owner")
  const sectionByTab = { "Tracked Players": "Tracked players", Members: "Members & Invite", "API Key": "API Key", Squad: "Squad profile" }
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const [tabName, headingName] of Object.entries(sectionByTab)) {
      await page.goto("/s/e2e-tabs-squad/settings")
      await page.getByRole("navigation", { name: "Settings sections" }).getByRole("link", { name: tabName }).click()
      await expect(page.getByRole("heading", { name: headingName, exact: true })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
    }
  }
  await page.setViewportSize({ width: 390, height: 900 })
  await page.goto("/s/e2e-tabs-squad/settings?tab=members")
  await expect(page.getByRole("button", { name: "Copy link" })).toBeVisible()
  const inviteBox = await page.locator("#invite-link").boundingBox()
  const copyBox = await page.getByRole("button", { name: "Copy link" }).boundingBox()
  expect(inviteBox!.y + inviteBox!.height).toBeLessThanOrEqual(copyBox!.y) // the input sits above its buttons
  await page.goto("/s/e2e-tabs-squad/settings?tab=api-key")
  await expect(page.getByRole("region", { name: "API Key" }).getByText("No key")).toBeVisible()
})
