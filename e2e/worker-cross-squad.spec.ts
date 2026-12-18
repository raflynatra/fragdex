import { eq, inArray } from "drizzle-orm"
import { expect, test } from "./fixtures"
import { players, squadMembers, squadPlayers, squads, syncJobs } from "@/db/schema"
import { createWorkerHarness, findPlayer, queueRemovePlayer, readDatabase, resetPlayersToSeed, startFakeHenrik, type FakeHenrik } from "./harness"

// Runs the real worker like worker-flows.spec.ts (hence the name: it must run after flows.spec.ts, which expects a DB no worker has touched).
// Two Squads share one player (the fixture's admin). Each Squad's pages show only its own players, and a Removal in one leaves the other untouched.
test.describe.configure({ mode: "serial" })

const SECOND_SQUAD_SLUG = "e2e-cross-squad"
const ALICE = { puuid: "e2e-cross-alice", riotId: "Alice#1001" } // only in the first Squad ("squad")
const BOB = { puuid: "e2e-cross-bob", riotId: "Bob#2002" } // only in the second Squad
const cardLink = (squadSlug: string, riotIdSlug: string) => `a[href^="/s/${squadSlug}/p/${riotIdSlug}"]`
const SHARED_LINK = "Player0-1000"

let henrik: FakeHenrik
let workerHarness: ReturnType<typeof createWorkerHarness>
let secondSquadId: number
let sharedPuuid: string

test.beforeAll(async () => {
  henrik = await startFakeHenrik()
  workerHarness = createWorkerHarness(henrik.baseUrl)
})
test.afterAll(async () => {
  await workerHarness.stop()
  await henrik.stop()
})

test.beforeEach(() => {
  const now = Date.now()
  readDatabase((db) => {
    const firstSquad = db.select().from(squads).where(eq(squads.slug, "squad")).get()!
    sharedPuuid = db.select().from(squadPlayers).where(eq(squadPlayers.squadId, firstSquad.id)).get()!.puuid
    for (const player of [ALICE, BOB]) db.insert(players).values({ ...player, region: "eu", backfillDoneAt: now }).run()
    secondSquadId = db.insert(squads).values({ name: "Cross Squad", slug: SECOND_SQUAD_SLUG, ownerUserId: firstSquad.ownerUserId, createdAt: now }).returning({ id: squads.id }).get().id
    db.insert(squadMembers).values({ squadId: secondSquadId, userId: firstSquad.ownerUserId!, role: "owner", joinedAt: now }).run()
    db.insert(squadPlayers).values([
      { squadId: firstSquad.id, puuid: ALICE.puuid, addedAt: now },
      { squadId: secondSquadId, puuid: sharedPuuid, addedAt: now }, { squadId: secondSquadId, puuid: BOB.puuid, addedAt: now },
    ]).run()
  })
})

test.afterEach(async () => {
  await workerHarness.stop()
  readDatabase((db) => {
    db.delete(syncJobs).run()
    db.delete(squads).where(eq(squads.slug, SECOND_SQUAD_SLUG)).run() // members and squad_players cascade
    db.delete(squadPlayers).where(inArray(squadPlayers.puuid, [ALICE.puuid, BOB.puuid])).run()
    db.delete(players).where(inArray(players.puuid, [ALICE.puuid, BOB.puuid])).run()
  })
  resetPlayersToSeed()
})

test("each Squad shows only its own players, and Removal in one leaves the other untouched", async ({ page }) => {
  await page.goto("/s/squad")
  await expect(page.locator(cardLink("squad", SHARED_LINK)).first()).toBeVisible()
  await expect(page.locator(cardLink("squad", "Alice-1001")).first()).toBeVisible()
  await expect(page.locator(cardLink("squad", "Bob-2002"))).toHaveCount(0)
  await expect(page.getByText("2 Tracked Players", { exact: false }).first()).toBeVisible()

  await page.goto(`/s/${SECOND_SQUAD_SLUG}`)
  await expect(page.locator(cardLink(SECOND_SQUAD_SLUG, SHARED_LINK)).first()).toBeVisible()
  await expect(page.locator(cardLink(SECOND_SQUAD_SLUG, "Bob-2002")).first()).toBeVisible()
  await expect(page.locator(cardLink(SECOND_SQUAD_SLUG, "Alice-1001"))).toHaveCount(0)
  await page.goto(`/s/${SECOND_SQUAD_SLUG}/p/Alice-1001/overview`) // another Squad's player is not-found here, not only hidden from the list
  await expect(page.getByText("This page could not be found")).toBeVisible()

  // The Removal rule: the shared player leaves the second Squad only.
  workerHarness.start()
  queueRemovePlayer(sharedPuuid, secondSquadId)
  await expect.poll(() => readDatabase((db) => db.select().from(squadPlayers).where(eq(squadPlayers.squadId, secondSquadId)).all().find((row) => row.puuid === sharedPuuid)?.status), { timeout: 30_000, intervals: [250] }).toBe("removed")
  expect(findPlayer(sharedPuuid)?.status).toBe("active") // the first Squad still tracks them, so the player is not removed or purged
  await expect.poll(() => readDatabase((db) => db.select().from(syncJobs).where(inArray(syncJobs.status, ["pending", "running"])).all().length), { timeout: 30_000, intervals: [250] }).toBe(0)

  await page.goto(`/s/${SECOND_SQUAD_SLUG}`)
  await expect(page.locator(cardLink(SECOND_SQUAD_SLUG, SHARED_LINK))).toHaveCount(0)
  await expect(page.getByText("No Competitive Matches", { exact: false })).toBeVisible() // Bob has no Matches, so with the shared player gone the Squad has nothing to show
  expect(readDatabase((db) => db.select().from(squadPlayers).where(eq(squadPlayers.puuid, BOB.puuid)).get()?.status)).toBe("active")
  await page.goto("/s/squad")
  await expect(page.locator(cardLink("squad", SHARED_LINK)).first()).toBeVisible()
  await expect(page.locator(cardLink("squad", "Alice-1001")).first()).toBeVisible()
  await expect(page.getByText("2 Tracked Players", { exact: false }).first()).toBeVisible()
})
