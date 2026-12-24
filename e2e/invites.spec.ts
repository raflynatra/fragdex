import { and, eq } from "drizzle-orm"
import { playerInvites, players, squadMembers, squadPlayers, squads } from "@/db/schema"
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

  // Removing a Member replaces the group link too, so they can't rejoin with the one they have.
  await signInAs(SIGNED_IN_TOKEN)
  await page.goto("/s/squad/settings?tab=members")
  const linkBeforeRemoval = await inviteInput.inputValue()
  const joinerRow = page.getByRole("listitem").filter({ hasText: "Joiner" })
  await joinerRow.getByRole("button", { name: "Remove" }).click()
  await expect(joinerRow.getByText("The group link changes too")).toBeVisible()
  await joinerRow.getByRole("button", { name: "Confirm" }).click()
  await expect(joinerRow).toHaveCount(0)
  await expect(inviteInput).not.toHaveValue(linkBeforeRemoval)
  await signInAs("e2e-joiner")
  await page.goto(new URL(linkBeforeRemoval).pathname)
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

test("a personal link: create, replace, copy and revoke; open signed out, join and be linked once", async ({ page, context }) => {
  const puuid = "puuid-e2e-invitee"
  const riotId = "WideInviteeName1#WWWWW" // 16 + 5 characters, the longest Riot ID
  const longSquadName = "W".repeat(50)
  const signInAs = async (token: string | null) => {
    await context.clearCookies()
    if (token) await context.addCookies([signedInCookie(token)])
  }
  const { squadName, inviteeId } = readDatabase((db) => {
    const squad = db.select().from(squads).where(eq(squads.slug, "squad")).get()!
    db.insert(players).values({ puuid, riotId, region: "ap" }).run()
    db.insert(squadPlayers).values({ squadId: squad.id, puuid, addedAt: Date.now() }).run()
    db.update(squads).set({ name: longSquadName }).where(eq(squads.id, squad.id)).run()
    seedSignedInUser(db, { token: "e2e-second", email: "second@example.test", name: "Second Person" })
    return { squadName: squad.name, inviteeId: seedSignedInUser(db, { token: "e2e-invitee", email: "invitee@example.test", name: "Invitee" }) }
  })
  const unusedToken = () => readDatabase((db) => db.select().from(playerInvites).where(eq(playerInvites.puuid, puuid)).get()?.token)
  const inviteeMembership = () => readDatabase((db) => db.select().from(squadMembers).where(eq(squadMembers.userId, inviteeId)).get())
  const linkInput = page.getByLabel(`Personal link for ${riotId}`)
  const picker = page.getByRole("combobox", { name: "Player for a personal link" })
  const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)
  async function capture(state: string) {
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      await page.waitForTimeout(300) // buttons transition into their height for this width
      expect(await noOverflow(), `${state} at ${width}px`).toBe(true)
      if (width !== 768) await page.screenshot({ path: `test-results/240/${state}-${width}.png`, fullPage: true })
    }
  }
  async function createLink() {
    await expect(async () => { // a click before hydration opens nothing
      await picker.click()
      await expect(page.getByRole("option", { name: riotId })).toBeVisible({ timeout: 1000 })
    }).toPass()
    await page.getByRole("option", { name: riotId }).click()
    await page.getByRole("button", { name: /^(Create|Replace) link$/ }).click()
  }

  try {
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    await page.goto("/s/squad/settings?tab=members")
    await expect(page.getByText("Send it privately, not to a group chat.")).toBeVisible()
    await createLink()
    await expect(linkInput).toHaveValue(/\/invite\/[A-Za-z0-9_-]{22}$/)
    await expect(page.getByRole("button", { name: "Replace link" })).toBeFocused()
    const firstLink = await linkInput.inputValue()
    await page.getByRole("button", { name: "Replace link" }).click()
    await expect(linkInput).not.toHaveValue(firstLink)
    const replacedLink = await linkInput.inputValue()
    await page.getByRole("button", { name: `Copy link for ${riotId}` }).click()
    await expect(page.getByRole("status").filter({ hasText: "copied" })).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(replacedLink)
    await page.setViewportSize({ width: 390, height: 900 })
    for (const target of [picker, linkInput, page.getByRole("button", { name: "Replace link" }), page.getByRole("button", { name: `Copy link for ${riotId}` }), page.getByRole("button", { name: `Revoke link for ${riotId}` })]) {
      await expect.poll(async () => (await target.boundingBox())!.height).toBeGreaterThanOrEqual(44) // buttons transition into the new height
    }
    await capture("settings-members")
    for (const width of [1024, 1440]) { // the longest Riot ID is shown whole; the link field gives way
      await page.setViewportSize({ width, height: 900 })
      const shownName = page.getByRole("list", { name: "Unused personal links" }).getByText("WideInviteeName1", { exact: true })
      expect(await shownName.evaluate((element) => element.scrollWidth <= element.clientWidth), `whole name at ${width}px`).toBe(true)
    }
    await page.setViewportSize({ width: 1440, height: 900 })

    const revokeButton = page.getByRole("button", { name: `Revoke link for ${riotId}` })
    await revokeButton.click()
    await page.getByRole("button", { name: "Cancel" }).click()
    await expect(revokeButton).toBeFocused()
    await revokeButton.click()
    await capture("settings-members-revoke")
    await page.getByRole("button", { name: "Confirm" }).click()
    await expect(linkInput).toHaveCount(0)
    await expect(picker).toBeFocused()
    await page.goto(new URL(replacedLink).pathname)
    await expect(page.getByRole("heading", { name: "This invite is no longer valid" })).toBeVisible()

    await page.goto("/s/squad/settings?tab=members")
    await createLink()
    await expect(linkInput).toBeVisible()
    const invitePath = new URL(await linkInput.inputValue()).pathname
    const token = unusedToken()

    // The Owner: told why, and the link stays unused.
    await page.goto(invitePath)
    await expect(page.getByRole("heading", { name: "Nothing changed" })).toBeVisible()
    await expect(page.getByText("You're the Owner of this Squad")).toBeVisible()
    await capture("invite-owner")

    // Signed out: sign-in with the Squad's name only.
    await signInAs(null)
    await page.goto(invitePath)
    await expect(page.getByRole("heading", { name: `Sign in to join ${longSquadName}` })).toBeVisible()
    await expect(page.getByText("WideInviteeName1")).toHaveCount(0)
    await capture("invite-signed-out")
    const next = new URL(page.url()).searchParams.get("next")!

    // Fetching the page as a signed-in person, or preloading it in a hidden tab, spends nothing.
    await signInAs("e2e-invitee")
    expect((await page.request.get(invitePath)).ok()).toBe(true)
    const hiddenTab = await context.newPage()
    await hiddenTab.addInitScript(() => Object.defineProperty(document, "visibilityState", { get: () => "hidden" }))
    await hiddenTab.goto(invitePath)
    await expect(hiddenTab.getByRole("button", { name: "Join Squad" })).toBeVisible()
    for (const width of [390, 1440]) {
      await hiddenTab.setViewportSize({ width, height: 900 })
      await hiddenTab.screenshot({ path: `test-results/240/invite-join-${width}.png`, fullPage: true })
    }
    await hiddenTab.waitForTimeout(1500)
    await hiddenTab.close()
    expect(inviteeMembership()).toBeUndefined()
    expect(unusedToken()).toBe(token)

    // Opening it joins, links and lands on Home.
    await page.goto(next)
    await expect(page).toHaveURL(/\/s\/squad$/)
    expect(inviteeMembership()).toMatchObject({ role: "member", linkedPuuid: puuid })
    expect(unusedToken()).toBeUndefined()

    await signInAs("e2e-second")
    await page.goto(invitePath)
    await expect(page.getByRole("heading", { name: "This invite is no longer valid" })).toBeVisible()
    await capture("invite-invalid")
    await page.goto("/s/squad")
    await expect(page.getByText(notFoundText)).toBeVisible()

    // The other "nothing changed" reason, on a fresh link.
    const reopenWith = (linkedPuuid: string, linkToken: string) => readDatabase((db) => {
      db.update(squadMembers).set({ linkedPuuid }).where(eq(squadMembers.userId, inviteeId)).run()
      db.insert(playerInvites).values({ squadId: db.select().from(squads).where(eq(squads.slug, "squad")).get()!.id, puuid, token: linkToken, createdAt: Date.now() }).run()
    })
    await signInAs("e2e-invitee") // the person it linked gets the same page
    await page.goto(invitePath)
    await expect(page.getByRole("heading", { name: "This invite is no longer valid" })).toBeVisible()
    const otherPuuid = readDatabase((db) => {
      const seededPuuid = db.select().from(squadMembers).where(eq(squadMembers.userId, "user-e2e-signed-in-session")).get()!.linkedPuuid!
      db.update(squadMembers).set({ linkedPuuid: null }).where(eq(squadMembers.userId, "user-e2e-signed-in-session")).run()
      db.delete(playerInvites).run()
      return seededPuuid
    })
    try {
      reopenWith(otherPuuid, "e2e-linked-elsewhere-token")
      await page.goto("/invite/e2e-linked-elsewhere-token")
      await expect(page.getByText("You're already linked to another player")).toBeVisible()
      await capture("invite-linked-elsewhere")
    } finally {
      readDatabase((db) => {
        db.update(squadMembers).set({ linkedPuuid: null }).where(eq(squadMembers.userId, inviteeId)).run()
        db.update(squadMembers).set({ linkedPuuid: otherPuuid }).where(eq(squadMembers.userId, "user-e2e-signed-in-session")).run()
      })
    }

    // The link is used by someone else while the page is open: the page changes in place and its new heading takes focus.
    await signInAs("e2e-second")
    const racingTab = await context.newPage()
    await racingTab.addInitScript(() => Object.defineProperty(document, "visibilityState", { get: () => "hidden" })) // join by the button only
    await racingTab.goto("/invite/e2e-linked-elsewhere-token")
    const joinButton = racingTab.getByRole("button", { name: "Join Squad" })
    await expect(joinButton).toBeVisible()
    readDatabase((db) => db.delete(playerInvites).run())
    const invalidHeading = racingTab.getByRole("heading", { name: "This invite is no longer valid" })
    await expect(async () => { // a click before hydration does nothing
      if (await joinButton.isVisible()) await joinButton.click({ timeout: 1000 })
      await expect(invalidHeading).toBeFocused({ timeout: 2000 })
    }).toPass()
    await expect(racingTab.getByText("If you've already joined, open it from your Squads below.")).toBeVisible()
    await racingTab.close()

    // Revoking a link that was just used: no reload advice, and focus stays on the page even with nobody left to pick.
    await signInAs(SIGNED_IN_TOKEN)
    await page.goto("/s/squad/settings?tab=members")
    await createLink()
    await page.getByRole("button", { name: `Revoke link for ${riotId}` }).click()
    readDatabase((db) => {
      db.update(squadMembers).set({ linkedPuuid: puuid }).where(eq(squadMembers.userId, inviteeId)).run()
      db.delete(playerInvites).run()
    })
    await page.getByRole("button", { name: "Confirm" }).click()
    await expect(page.getByRole("alert").filter({ hasText: "That link is no longer there" })).toHaveText("That link is no longer there")
    await expect(page.getByText("Every Tracked Player is already linked to someone.")).toBeFocused()
  } finally {
    readDatabase((db) => {
      db.delete(squadMembers).where(eq(squadMembers.userId, inviteeId)).run()
      db.delete(playerInvites).run()
      db.delete(squadPlayers).where(eq(squadPlayers.puuid, puuid)).run()
      db.delete(players).where(eq(players.puuid, puuid)).run()
      db.update(squads).set({ name: squadName }).where(eq(squads.slug, "squad")).run()
    })
  }
})

test("several personal links: rows line up, feedback stays in view; no Tracked Players; a failed join keeps focus", async ({ page, context }) => {
  const riotIds = [`${"W".repeat(16)}#${"W".repeat(5)}`, "Jett#1", "MiddlingName#EUW"]
  const puuids = riotIds.map((_, playerIndex) => `puuid-e2e-row-${playerIndex}`)
  const { squadId, emptySquadId } = readDatabase((db) => {
    const squad = db.select().from(squads).where(eq(squads.slug, "squad")).get()!
    for (const [playerIndex, riotId] of riotIds.entries()) {
      db.insert(players).values({ puuid: puuids[playerIndex], riotId, region: "ap" }).run()
      db.insert(squadPlayers).values({ squadId: squad.id, puuid: puuids[playerIndex], addedAt: Date.now() + playerIndex }).run()
      db.insert(playerInvites).values({ squadId: squad.id, puuid: puuids[playerIndex], token: `e2e-row-token-${playerIndex}`, createdAt: Date.now() }).run()
    }
    const [emptySquad] = db.insert(squads).values({ name: "Empty", slug: "e2e-empty", ownerUserId: squad.ownerUserId, createdAt: Date.now() }).returning({ id: squads.id }).all()
    db.insert(squadMembers).values({ squadId: emptySquad.id, userId: squad.ownerUserId!, role: "owner", joinedAt: Date.now() }).run()
    seedSignedInUser(db, { token: "e2e-retry", email: "retry@example.test", name: "Retry" })
    return { squadId: squad.id, emptySquadId: emptySquad.id }
  })

  try {
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    await page.goto("/s/squad/settings?tab=members")
    await expect(page.getByRole("heading", { name: "Members", exact: true })).toBeVisible()
    const linkList = page.getByRole("list", { name: "Unused personal links" })
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 700 })
      for (const riotId of riotIds) {
        const copyButton = page.getByRole("button", { name: `Copy link for ${riotId}` })
        const copied = linkList.getByRole("listitem").filter({ has: copyButton }).getByRole("status")
        await expect(async () => { // a key press before hydration copies nothing
          await copyButton.evaluate((button) => button.scrollIntoView({ block: "center" }))
          await copyButton.press("Enter") // not click(): while the page settles after the resize, its own scroll can leave the button at the bottom edge
          await expect(copied).toHaveText(`Personal link for ${riotId} copied`, { timeout: 1000 })
        }).toPass()
        await expect(copied).toBeInViewport({ ratio: 1 })
      }
    }
    for (const width of [1024, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      const fieldLefts = await linkList.getByRole("textbox").evaluateAll((fields) => fields.map((field) => field.getBoundingClientRect().x))
      expect(fieldLefts, `three rows at ${width}px`).toHaveLength(3)
      expect(new Set(fieldLefts).size, `link fields line up at ${width}px`).toBe(1)
    }
    await page.setViewportSize({ width: 390, height: 900 }) // the longest Riot ID wraps, so nothing of it is cut off
    expect(await linkList.getByText("W".repeat(16), { exact: true }).evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)

    await page.goto("/s/e2e-empty/settings?tab=members")
    await expect(page.getByText("No Tracked Players yet. Add one under Tracked Players.")).toBeVisible()

    await context.clearCookies()
    await context.addCookies([signedInCookie("e2e-retry")])
    await page.addInitScript(() => Object.defineProperty(document, "visibilityState", { get: () => "hidden" })) // join by the button only
    await page.route("**/invite/e2e-row-token-0", (route) => (route.request().method() === "POST" ? route.abort() : route.fallback()))
    await page.goto("/invite/e2e-row-token-0")
    const joinButton = page.getByRole("button", { name: "Join Squad" })
    const failure = page.getByRole("alert").filter({ hasText: "Something went wrong" })
    await expect(async () => { // a key press before hydration does nothing
      await joinButton.press("Enter")
      await expect(failure).toBeVisible({ timeout: 1000 })
    }).toPass()
    await expect(joinButton).toBeFocused()
  } finally {
    readDatabase((db) => {
      db.delete(playerInvites).run()
      for (const puuid of puuids) {
        db.delete(squadPlayers).where(and(eq(squadPlayers.squadId, squadId), eq(squadPlayers.puuid, puuid))).run()
        db.delete(players).where(eq(players.puuid, puuid)).run()
      }
      db.delete(squadMembers).where(eq(squadMembers.squadId, emptySquadId)).run()
      db.delete(squads).where(eq(squads.id, emptySquadId)).run()
    })
  }
})
