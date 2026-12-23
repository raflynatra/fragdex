import { eq } from "drizzle-orm"
import { playerAliases, players, squadPlayers } from "@/db/schema"
import { expect, test } from "./fixtures"
import { ADMIN_RIOT_ID, FRIEND_RIOT_ID, readDatabase } from "./harness"

// The fixture Player has the recorded player card. The friend (recorded in every fixture Match) gets one here; the third player has none.
const friend = { puuid: "1696c909-3ea1-574e-8ca2-52329ec69778", riotId: FRIEND_RIOT_ID, cardId: "4e2283eb-44c4-dd2e-c0a3-9fbcf5c574fc" }
const cardless = { puuid: "3b32e641-6c09-56fe-88dd-7a4c2d212bda", riotId: "Player5#1005", cardId: null }
const cardImage = 'img[src*="/playercards/"]'
const onePixelPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64")

test.beforeAll(() => readDatabase((db) => {
  for (const player of [friend, cardless]) {
    db.insert(players).values({ ...player, region: "ap" }).run()
    db.insert(squadPlayers).values({ squadId: 1, puuid: player.puuid, addedAt: Date.now() }).run()
    db.insert(playerAliases).values({ riotId: player.riotId.toLowerCase(), puuid: player.puuid, lastSeenAt: Date.now() }).run() // Compare finds players by alias
  }
}))
test.afterAll(() => readDatabase((db) => {
  for (const { puuid } of [friend, cardless]) {
    db.delete(squadPlayers).where(eq(squadPlayers.puuid, puuid)).run()
    db.delete(playerAliases).where(eq(playerAliases.puuid, puuid)).run()
    db.delete(players).where(eq(players.puuid, puuid)).run()
  }
}))
// Avatars only render an image once it has loaded, so these images are answered instead of aborted.
test.beforeEach(({ context }) => context.route("https://media.valorant-api.com/**", (route) => route.fulfill({ contentType: "image/png", body: onePixelPng })))

test("a Tracked Player's card shows beside their name; a player without one keeps the main agent, and agent pictures stay", async ({ page }) => {
  const profilePath = `/s/squad/p/${ADMIN_RIOT_ID.replace("#", "-")}`

  await page.goto("/s/squad")
  const roster = page.getByRole("table", { name: "Tracked Players" })
  const rosterRow = (riotId: string) => roster.getByRole("row").filter({ has: page.getByRole("link", { name: riotId }) })
  await expect(rosterRow(ADMIN_RIOT_ID).locator(cardImage)).toHaveCount(1)
  await expect(rosterRow(friend.riotId).locator(cardImage)).toHaveAttribute("src", `https://media.valorant-api.com/playercards/${friend.cardId}/smallart.png`)
  await expect(rosterRow(cardless.riotId).locator('img[src*="/agents/"]')).toHaveCount(1)
  await expect(rosterRow(cardless.riotId).locator(cardImage)).toHaveCount(0)

  await page.goto("/s/squad/squad?act=all")
  const cabinet = page.getByRole("list", { name: "Trophy cabinet cards" })
  await expect(cabinet.getByRole("link", { name: ADMIN_RIOT_ID, exact: true })).toBeVisible() // the card adds nothing to the link's name
  await expect(cabinet.locator(cardImage).first()).toBeAttached()

  await page.goto(`/s/squad/compare?players=${[ADMIN_RIOT_ID, friend.riotId, cardless.riotId].map((riotId) => riotId.replace("#", "-")).join(",")}`)
  const comparison = page.getByRole("table", { name: "Stat comparison" })
  await expect(comparison.locator(`thead ${cardImage}`)).toHaveCount(2)
  await expect(comparison.locator(`tbody ${cardImage}`)).toHaveCount(0)

  await page.goto(`${profilePath}/teammates`)
  await expect(page.getByRole("table", { name: "Teammates" }).locator(cardImage)).toHaveCount(1)

  await page.goto(profilePath)
  await expect(page.getByRole("region", { name: "Plays with" }).locator(cardImage)).toHaveCount(1)
  const hero = page.locator("main header").first()
  await expect(hero.locator(cardImage)).toHaveCount(1)
  await expect(hero.locator('img[src*="/agents/"]')).toHaveCount(1) // the large art behind stays the agent
  await page.goto(`/s/squad/p/${cardless.riotId.replace("#", "-")}`)
  await expect(hero.locator(cardImage)).toHaveCount(0)
  await expect(hero.locator('img[src*="/agents/"]')).toHaveCount(2)

  for (const tab of ["matches", "agents"]) {
    await page.goto(`${profilePath}/${tab}`)
    await expect(page.locator('main img[src*="/agents/"]').first()).toBeAttached()
    await expect(page.locator(`main ${cardImage}`)).toHaveCount(1) // only the hero's
  }

  await page.goto("/s/squad?mode=competitive&act=all")
  const searchInput = page.getByRole("textbox", { name: "Player name" })
  const results = page.getByRole("dialog").getByRole("listitem")
  await expect(async () => { // a click before hydration does nothing
    await page.getByRole("button", { name: "Search players" }).click()
    await expect(searchInput).toBeFocused({ timeout: 1000 })
  }).toPass()
  await expect(results.locator(cardImage)).toHaveCount(2)
  await expect(results.filter({ hasText: cardless.riotId }).locator('img[src*="/agents/"]')).toHaveCount(1)
  await searchInput.press("Enter") // nothing typed: stays open
  await expect(results).toHaveCount(3)
  await searchInput.fill("nobody")
  await searchInput.press("Enter")
  await expect(page.getByText("No Tracked Player matches")).toBeVisible()
  await searchInput.fill(friend.riotId.toUpperCase())
  await expect(results.getByRole("link", { name: friend.riotId, exact: true })).toHaveAttribute("href", /mode=competitive&act=all$/)
  await searchInput.press("Enter")
  await expect(page).toHaveURL(new RegExp(`/p/${friend.riotId.replace("#", "-")}/overview\\?mode=competitive&act=all$`))
  await expect(searchInput).toHaveCount(0)
  await page.getByRole("button", { name: "Search players" }).click()
  await expect(searchInput).toHaveValue("")
  await expect(results).toHaveCount(3)

  await page.goto("/s/squad/settings")
  await expect(page.getByRole("listitem").filter({ hasText: friend.riotId }).locator(cardImage)).toHaveCount(1)
})
