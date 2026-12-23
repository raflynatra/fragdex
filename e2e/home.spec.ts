import type { BrowserContext, Page } from "@playwright/test"
import { and, eq, inArray } from "drizzle-orm"
import { openDatabase } from "@/db/connection"
import { getOrCreateInviteToken } from "@/db/invites"
import { players, squadMembers, squadPlayers, squads, users } from "@/db/schema"
import { E2E_AUTH_ENV } from "./auth-env"
import { seedSignedInUser } from "./auth-session"
import { expect, SIGNED_IN_TOKEN, signedInCookie, test } from "./fixtures"
import { ADMIN_RIOT_ID, FRIEND_RIOT_ID, readDatabase } from "./harness"

const homePath = "/s/squad"
const widths = [390, 768, 1440]
const clonedMatchPrefix = "clone"
// Recorded in the fixture Matches (8, 5 and 4 of the 8) but not tracked: tracking them gives the Squad three players, the Awards' minimum.
const extraPlayers = [
  { puuid: "1696c909-3ea1-574e-8ca2-52329ec69778", riotId: "Player4#1004" },
  { puuid: "3b32e641-6c09-56fe-88dd-7a4c2d212bda", riotId: "Player5#1005" },
  { puuid: "80c20246-b47f-50b8-ad8b-0dca5650694c", riotId: "Player6#1006" }, // 4 Matches: Win% under 5
]

function trackExtraPlayers() {
  const { sqlite, db } = openDatabase("data/e2e.db")
  try {
    for (const { puuid, riotId } of extraPlayers) {
      db.insert(players).values({ puuid, riotId, region: "ap" }).run()
      db.insert(squadPlayers).values({ squadId: 1, puuid, addedAt: Date.now() }).run()
    }
  } finally {
    sqlite.close()
  }
}

function untrackExtraPlayers() {
  const { sqlite, db } = openDatabase("data/e2e.db")
  try {
    const puuids = extraPlayers.map((player) => player.puuid)
    db.delete(squadPlayers).where(inArray(squadPlayers.puuid, puuids)).run()
    db.delete(players).where(inArray(players.puuid, puuids)).run()
  } finally {
    sqlite.close()
  }
}

/** Copies every fixture Match `copies` times (new ids, earlier start) so the Player reaches the Matches the Awards need. */
function cloneMatches(copies: number) {
  const { sqlite } = openDatabase("data/e2e.db")
  try {
    for (let copy = 1; copy <= copies; copy++) {
      for (const table of ["matches", "match_teams", "match_players"]) {
        const columns = (sqlite.prepare(`pragma table_info(${table})`).all() as { name: string }[]).map((column) => column.name)
        const selected = columns.map((column) => (column === "match_id" ? `'${clonedMatchPrefix}${copy}-' || match_id` : column === "started_at" ? `started_at - ${copy * 3_600_000}` : column))
        sqlite.exec(`insert into ${table} (${columns.join(",")}) select ${selected.join(",")} from ${table} where match_id not like '${clonedMatchPrefix}%'`)
      }
    }
  } finally {
    sqlite.close()
  }
}

function removeClonedMatches() {
  const { sqlite } = openDatabase("data/e2e.db")
  try {
    for (const table of ["match_players", "match_teams", "matches"]) sqlite.exec(`delete from ${table} where match_id like '${clonedMatchPrefix}%'`)
  } finally {
    sqlite.close()
  }
}

test.describe("Squad Home roster board", () => {
  test.beforeAll(trackExtraPlayers)
  test.afterAll(untrackExtraPlayers)

  test("the title is the Squad's name, with the player count, Mode and Act under it", async ({ page }) => {
    const squadName = readDatabase((db) => db.select().from(squads).get()!.name)
    await page.goto(homePath)
    await expect(page.getByRole("heading", { level: 1, name: squadName })).toBeVisible()
    await expect(page.getByText(/^\d+ Tracked Players? · .+ · .+/).first()).toBeVisible()
  })

  test("a Home row links to the player's Profile", async ({ page }) => {
    await page.goto(homePath)
    await page.getByRole("table", { name: "Tracked Players" }).getByRole("link", { name: "Player0#1000" }).click()
    await expect(page).toHaveURL(/\/s\/squad\/p\/Player0-1000\/overview/, { timeout: 45_000 })
  })

  test.describe("layout", () => {
    // Layout needs Tailwind, which the default local webpack dev run does not have (see flows.spec.ts); CI and E2E_PRODUCTION=1 do.
    test.beforeEach(() => test.skip(!process.env.E2E_PRODUCTION, "layout assertions need real Tailwind"))

    test("at 1440px the table shows every column as plain rows with no expander", async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto(homePath)
      const roster = page.getByRole("table", { name: "Tracked Players" })
      for (const header of ["Player", "Rank", "Win%", "Active", "Last 10", "ACS", "K/D"]) await expect(roster.getByRole("columnheader", { name: header, exact: true })).toBeVisible()
      await expect(roster.getByRole("button", { name: /Show more stats/ })).toBeHidden()
      await expect(page.getByRole("heading", { name: "Recent Matches" })).toBeVisible()
    })

    test("at 390px a row shows Player and Rank and an expander lists the rest", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 900 })
      await page.goto(homePath)
      const roster = page.getByRole("table", { name: "Tracked Players" })
      await expect(roster.getByRole("columnheader", { name: "Rank", exact: true })).toBeVisible()
      await expect(roster.getByRole("columnheader", { name: "ACS", exact: true })).toBeHidden()
      const expander = roster.getByRole("button", { name: /Show more stats for/ }).first()
      await expander.click()
      await expect(expander).toHaveAttribute("aria-expanded", "true")
      const panel = page.locator(`#${await expander.getAttribute("aria-controls")}`)
      for (const label of ["Win%", "Active", "Last 10", "ACS", "K/D"]) await expect(panel.getByText(label, { exact: true })).toBeVisible()
    })

    for (const width of [390, 768]) {
      test(`at ${width}px the Rank cell shows the full tier name`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 })
        await page.goto(homePath)
        const tierNames = page.getByRole("table", { name: "Tracked Players" }).locator('[role="cell"] span.truncate.text-sm.font-medium')
        await expect(tierNames.first()).toBeVisible()
        for (const tierName of await tierNames.all()) expect(await tierName.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
      })
    }

    test("at 390px the Player name and its sub-line are not truncated", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 900 })
      await page.goto(homePath)
      const roster = page.getByRole("table", { name: "Tracked Players" })
      await expect(roster.getByRole("link", { name: "Player0#1000" })).toBeVisible()
      const texts = roster.locator('[role="cell"]').first().locator("a, span.whitespace-nowrap")
      for (const text of await texts.all()) expect(await text.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
    })

    test("at 390px the expander shows the full Riot ID of the row", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 900 })
      await page.goto(homePath)
      const expander = page.getByRole("table", { name: "Tracked Players" }).getByRole("button", { name: /Show more stats for/ }).first()
      const riotId = (await expander.getAttribute("aria-label"))!.replace("Show more stats for ", "")
      await expander.click()
      await expect(page.locator(`#${await expander.getAttribute("aria-controls")}`).getByText(riotId, { exact: true })).toBeVisible()
    })

    test("a Win% under 5 Matches is muted and marked n<5", async ({ page }) => {
      await page.goto(homePath)
      await expect(page.getByRole("table", { name: "Tracked Players" }).getByText("n<5").first()).toBeVisible()
    })

    test.describe("with enough Matches for rate colouring and Highlights", () => {
      test.beforeAll(() => cloneMatches(2))
      test.afterAll(removeClonedMatches)

      test("a Win% from 5 Matches up is coloured and has no n<5 marker", async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 })
        await page.goto(homePath)
        const roster = page.getByRole("table", { name: "Tracked Players" })
        await expect(roster.getByText("n<5")).toHaveCount(0)
        await expect(roster.getByText(/^\d+\.\d%$/).first()).toBeVisible()
        const winPercents = await roster.getByText(/^\d+\.\d%$/).all()
        expect(winPercents.length).toBeGreaterThan(0)
        for (const winPercent of winPercents) {
          const percent = parseFloat((await winPercent.textContent())!)
          if (percent >= 50) await expect(winPercent).toHaveClass(/text-win/)
          else if (percent < 45) await expect(winPercent).toHaveClass(/text-loss/)
          else await expect(winPercent).not.toHaveClass(/text-(win|loss)/)
        }
      })

      test("at 390px the Highlight cards scroll sideways inside a snapping container with the overflow fade", async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 900 })
        await page.goto(homePath)
        const highlights = page.getByRole("region", { name: "Highlights" })
        await expect(highlights.getByRole("link")).not.toHaveCount(0)
        const scroller = highlights.locator("div").first()
        await expect(scroller).toHaveCSS("scroll-snap-type", /x/)
        await expect(scroller).not.toHaveCSS("mask-image", "none")
        expect(await scroller.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true)
      })

      test("at 1440px the Highlight cards show in one row without a scroll container", async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 })
        await page.goto(homePath)
        const scroller = page.getByRole("region", { name: "Highlights" }).locator("div").first()
        expect(await scroller.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
      })
    })

    test.describe("no horizontal page overflow", () => {
      for (const width of widths) {
        test(`at ${width}px on Home`, async ({ page }) => {
          await page.setViewportSize({ width, height: 900 })
          await page.goto(homePath)
          await expect(page.getByRole("table", { name: "Tracked Players" })).toBeVisible()
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
        })
      }
    })
  })
})

test.describe("the banner for a viewer with no Linked Player", () => {
  const bannerText = "You're not linked to a player yet."
  const memberText = `${bannerText} Ask the Owner to link you.`
  const banner = (page: Page) => page.getByRole("region", { name: "Linked Player" })

  async function signInAs(context: BrowserContext, token: string) {
    await context.clearCookies({ name: signedInCookie(token).name }) // the dismissal cookie stays: same browser
    await context.addCookies([signedInCookie(token)])
  }

  async function openAccountMenu(page: Page) {
    await expect(async () => {
      await page.getByRole("button", { name: "Account menu" }).click()
      await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible({ timeout: 1000 })
    }).toPass()
  }

  /** A click before hydration does nothing, so click until the banner is gone. */
  async function dismiss(page: Page) {
    await expect(async () => {
      await banner(page).getByRole("button", { name: "Dismiss" }).press("Enter", { timeout: 1000 })
      await expect(banner(page)).toHaveCount(0, { timeout: 2000 })
    }).toPass()
    // The banner hides at once; the server action sets the cookie a moment later.
    await expect.poll(async () => (await page.context().cookies()).some((cookie) => cookie.name.startsWith("link-banner-dismissed-"))).toBe(true)
  }

  /** A Squad of its own with an unlinked Owner (`<token>`) and Member (`<token>-member`), tracking `statuses.length` players. */
  function seedUnlinkedSquad(token: string, statuses: ("active" | "removed")[]) {
    return readDatabase((db) => {
      const ownerId = seedSignedInUser(db, { token, email: `${token}@example.test`, name: "Banner Owner" })
      const memberId = seedSignedInUser(db, { token: `${token}-member`, email: `${token}-member@example.test`, name: "Banner Member" })
      const now = Date.now()
      const squadId = db.insert(squads).values({ name: token, slug: token, ownerUserId: ownerId, createdAt: now }).returning({ id: squads.id }).get().id
      db.insert(squadMembers).values([{ squadId, userId: ownerId, role: "owner", joinedAt: now }, { squadId, userId: memberId, role: "member", joinedAt: now }]).run()
      statuses.forEach((status, index) => {
        const puuid = `puuid-${token}-${index}`
        db.insert(players).values({ puuid, riotId: `Banner${index}#${token.length}${index}`, region: "eu" }).run()
        db.insert(squadPlayers).values({ squadId, puuid, status, addedAt: now, removedAt: status === "removed" ? now : null }).run()
      })
      return { squadId, memberId, path: `/s/${token}` }
    })
  }

  test("join by the group link, see the banner, get linked by the Owner: no banner and the You badge", async ({ page, context }) => {
    const [friend] = extraPlayers.filter((player) => player.riotId === FRIEND_RIOT_ID)
    const { joinerId, invitePath } = readDatabase((db) => {
      db.insert(players).values({ puuid: friend.puuid, riotId: friend.riotId, region: "ap" }).run()
      db.insert(squadPlayers).values({ squadId: 1, puuid: friend.puuid, addedAt: Date.now() }).run()
      const userId = seedSignedInUser(db, { token: "e2e-banner-joiner", email: "banner-joiner@example.test", name: "Banner Joiner" })
      return { joinerId: userId, invitePath: `/invite/${getOrCreateInviteToken(db, 1)}` }
    })
    const friendRow = page.getByRole("table", { name: "Tracked Players" }).getByRole("row").filter({ has: page.getByRole("link", { name: friend.riotId }) })
    try {
      await signInAs(context, "e2e-banner-joiner")
      await page.goto(invitePath)
      await expect(page).toHaveURL(/\/s\/squad$/)
      await expect(banner(page)).toContainText(memberText)
      await expect(banner(page).getByRole("link")).toHaveCount(0)
      await openAccountMenu(page)
      await expect(page.getByText("No Linked Player yet. Ask the Owner to link you.")).toBeVisible()
      await expect(page.getByRole("link", { name: /No Linked Player yet/ })).toHaveCount(0)

      await signInAs(context, SIGNED_IN_TOKEN)
      await page.goto("/s/squad")
      await expect(friendRow).toBeVisible()
      await expect(banner(page)).toHaveCount(0) // the Owner is linked
      await page.goto("/s/squad/settings?tab=members")
      await expect(async () => {
        await page.getByRole("combobox", { name: "Linked Player for Banner Joiner" }).click()
        await expect(page.getByRole("option", { name: friend.riotId })).toBeVisible({ timeout: 1000 })
      }).toPass()
      await page.getByRole("option", { name: friend.riotId }).click()
      await expect(page.getByRole("listitem").filter({ hasText: "Banner Joiner" }).getByText("Saved")).toBeVisible()

      await signInAs(context, "e2e-banner-joiner")
      await page.goto("/s/squad")
      await expect(friendRow.getByText("You", { exact: true })).toBeVisible()
      await expect(banner(page)).toHaveCount(0)

      // Cleared again: the banner is back.
      readDatabase((db) => db.update(squadMembers).set({ linkedPuuid: null }).where(eq(squadMembers.userId, joinerId)).run())
      await page.reload()
      await expect(banner(page)).toContainText(memberText)
    } finally {
      readDatabase((db) => {
        db.delete(users).where(eq(users.id, joinerId)).run()
        db.delete(squadPlayers).where(eq(squadPlayers.puuid, friend.puuid)).run()
        db.delete(players).where(eq(players.puuid, friend.puuid)).run()
      })
    }
  })

  test("dismissing is remembered for that Squad and account: not sent on reload, even after a link is cleared", async ({ page, context }) => {
    const { squadId, memberId, path } = seedUnlinkedSquad("e2e-banner-dismiss", ["active"])
    const other = seedUnlinkedSquad("e2e-banner-other", ["active"])
    readDatabase((db) => db.insert(squadMembers).values({ squadId: other.squadId, userId: memberId, role: "member", joinedAt: Date.now() }).run())
    const serverHtml = async () => (await page.request.get(path)).text()
    await signInAs(context, "e2e-banner-dismiss-member")
    await page.goto(path)
    await expect(banner(page)).toContainText(memberText)
    expect(await serverHtml()).toContain("linked to a player yet")

    await dismiss(page)
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused()
    // A key press makes the title :focus-visible, the case that would draw the browser's full-width box.
    if (process.env.E2E_PRODUCTION) await expect(page.getByRole("heading", { level: 1 })).toHaveCSS("outline-style", "none")
    // No flash: the server leaves it out of the response, so there is nothing to hide after load.
    expect(await serverHtml()).not.toContain("linked to a player yet")
    await page.reload()
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    await expect(banner(page)).toHaveCount(0)

    const linkMember = (linkedPuuid: string | null) => readDatabase((db) => db.update(squadMembers).set({ linkedPuuid }).where(and(eq(squadMembers.squadId, squadId), eq(squadMembers.userId, memberId))).run())
    linkMember("puuid-e2e-banner-dismiss-0")
    linkMember(null)
    await page.reload()
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    await expect(banner(page)).toHaveCount(0)

    await page.goto(other.path) // another Squad
    await expect(banner(page)).toBeVisible()
    await signInAs(context, "e2e-banner-dismiss") // another account in this browser
    await page.goto(path)
    await expect(banner(page)).toBeVisible()
  })

  test("the Owner's banner and account menu link to Settings → Members", async ({ page, context }) => {
    const { path } = seedUnlinkedSquad("e2e-banner-owner", ["active"])
    await signInAs(context, "e2e-banner-owner")
    await page.goto(path)
    await openAccountMenu(page)
    await page.getByRole("link", { name: "No Linked Player yet" }).click()
    await expect(page).toHaveURL(/\/s\/e2e-banner-owner\/settings\?tab=members$/)
    await expect(page.getByRole("heading", { name: "Members & Invite" })).toBeVisible()

    await page.goto(path)
    await banner(page).getByRole("link", { name: "Link yourself in Settings → Members" }).press("Enter")
    await expect(page).toHaveURL(/\/s\/e2e-banner-owner\/settings\?tab=members$/)
  })

  test("no banner without an active Tracked Player; a removed player's link counts as not linked", async ({ page, context }) => {
    const empty = seedUnlinkedSquad("e2e-banner-empty", ["removed"])
    await signInAs(context, "e2e-banner-empty")
    await page.goto(empty.path)
    await expect(page.getByText("No Tracked Player yet")).toBeVisible()
    await expect(banner(page)).toHaveCount(0)

    const removed = seedUnlinkedSquad("e2e-banner-removed", ["removed", "active"])
    readDatabase((db) => db.update(squadMembers).set({ linkedPuuid: "puuid-e2e-banner-removed-0" }).where(eq(squadMembers.userId, removed.memberId)).run())
    await signInAs(context, "e2e-banner-removed-member")
    await page.goto(removed.path)
    await expect(banner(page)).toContainText(memberText)
  })

  test("the Operator, not a Member of the Squad, gets not-found and no banner", async ({ page, context }) => {
    const operatorId = readDatabase((db) => seedSignedInUser(db, { token: "e2e-banner-operator", email: E2E_AUTH_ENV.OPERATOR_EMAIL, name: "The Operator" }))
    try {
      const { path } = seedUnlinkedSquad("e2e-banner-outside", ["active"])
      await signInAs(context, "e2e-banner-operator")
      await page.goto(path)
      await expect(page.getByText("This page could not be found")).toBeVisible()
      await expect(banner(page)).toHaveCount(0)
    } finally {
      readDatabase((db) => db.delete(users).where(eq(users.id, operatorId)).run()) // other specs seed the Operator themselves
    }
  })

  test("a mouse dismissal lasts a year, leaves no focus box, and no cached Home brings the banner back", async ({ page, context }) => {
    const { path } = seedUnlinkedSquad("e2e-banner-mouse", ["active"])
    await signInAs(context, "e2e-banner-mouse-member")
    const homeLink = page.getByRole("navigation").getByRole("link", { name: "Home" })
    const title = page.getByRole("heading", { level: 1 })
    const toSquadPage = async () => {
      await page.getByRole("navigation").getByRole("link", { name: "Squad" }).click()
      await expect(page).toHaveURL(/\/squad(\?|$)/)
    }
    const expectHomeWithoutBanner = async () => {
      await expect(page).toHaveURL(new RegExp(`${path}$`))
      await expect(title).toBeVisible()
      await expect(banner(page)).toHaveCount(0)
    }

    // Put a Home with the banner in the history and the router cache before dismissing.
    await page.goto(path)
    await expect(banner(page)).toBeVisible()
    await toSquadPage()
    await homeLink.click()
    await expect(banner(page)).toBeVisible()

    const actionResponse = page.waitForResponse((response) => response.request().method() === "POST")
    await banner(page).getByRole("button", { name: "Dismiss" }).click()
    await expect(banner(page)).toHaveCount(0)
    await expect(title).toBeFocused()
    if (process.env.E2E_PRODUCTION) await expect(title).toHaveCSS("outline-style", "none")
    await actionResponse

    const dismissal = (await context.cookies()).find((cookie) => cookie.name.startsWith("link-banner-dismissed-"))!
    expect(dismissal).toMatchObject({ value: "1", path: "/", httpOnly: true, sameSite: "Lax", secure: false }) // the e2e base URL is http
    const lifetimeDays = (dismissal.expires - Date.now() / 1000) / 86_400
    expect(lifetimeDays).toBeGreaterThan(364)
    expect(lifetimeDays).toBeLessThan(365.001) // the browser and Node clocks differ by a few ms

    await page.goBack() // the Squad page
    await expect(page).toHaveURL(/\/squad$/)
    await page.goBack() // the Home first seen with the banner
    await expectHomeWithoutBanner()
    await page.goForward()
    await page.goForward()
    await expectHomeWithoutBanner()
    await toSquadPage()
    await homeLink.click()
    await expectHomeWithoutBanner()
  })

  for (const width of widths) {
    test(`at ${width}px the Owner's banner causes no horizontal page overflow and is easy to tap`, async ({ page }) => {
      test.skip(!process.env.E2E_PRODUCTION, "layout assertions need real Tailwind")
      const seededOwner = and(eq(squadMembers.squadId, 1), eq(squadMembers.userId, `user-${SIGNED_IN_TOKEN}`))
      const linkedPuuid = readDatabase((db) => db.select().from(squadMembers).where(seededOwner).get()!.linkedPuuid)
      readDatabase((db) => db.update(squadMembers).set({ linkedPuuid: null }).where(seededOwner).run())
      try {
        await page.setViewportSize({ width, height: 900 })
        await page.goto(homePath)
        await expect(banner(page)).toBeVisible()
        await expect(page.getByRole("table", { name: "Tracked Players" }).getByRole("link", { name: ADMIN_RIOT_ID })).toBeVisible()
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
        if (width < 768) {
          for (const control of [banner(page).getByRole("link"), banner(page).getByRole("button", { name: "Dismiss" })]) expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44)
        }
      } finally {
        readDatabase((db) => db.update(squadMembers).set({ linkedPuuid }).where(seededOwner).run())
      }
    })
  }
})
