import { eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { players, squadPlayers, squads, syncJobs } from "@/db/schema"
import { UNDO_WINDOW_MS } from "@/lib/tracked-player-input"
import { getPlayerEditorRows, queueAddPlayer, queueRemovePlayer, queueUndoRemove } from "./player-editor"

const NOW = 1_000_000_000_000
const SQUAD = 1
const OTHER_SQUAD = 2

function setup() {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  db.insert(squads).values([{ id: SQUAD, name: "One", slug: "one", createdAt: 0 }, { id: OTHER_SQUAD, name: "Two", slug: "two", createdAt: 0 }]).run()
  db.insert(players).values([
    { puuid: "p-first", riotId: "First#0001", region: "eu" },
    { puuid: "p-ana", riotId: "ana#4040", region: "eu" },
    { puuid: "p-elsewhere", riotId: "Elsewhere#0009", region: "eu" },
  ]).run()
  db.insert(squadPlayers).values([
    { squadId: SQUAD, puuid: "p-first", addedAt: 1 }, { squadId: SQUAD, puuid: "p-ana", addedAt: 2 }, { squadId: OTHER_SQUAD, puuid: "p-elsewhere", addedAt: 3 },
  ]).run()
  return db
}
const jobs = (db: ReturnType<typeof setup>) => db.select().from(syncJobs).all()
const removeFromSquad = (db: ReturnType<typeof setup>, puuid: string, removedAt: number) =>
  db.update(squadPlayers).set({ status: "removed", removedAt }).where(eq(squadPlayers.puuid, puuid)).run()

describe("getPlayerEditorRows", () => {
  it("lists only this Squad's players, in add order", () => {
    const db = setup()
    db.insert(players).values({ puuid: "p-zed", riotId: "Zed#0003", region: "na" }).run()
    db.insert(squadPlayers).values({ squadId: SQUAD, puuid: "p-zed", addedAt: 4 }).run()
    expect(getPlayerEditorRows(db, SQUAD, NOW).map((row) => row.puuid)).toEqual(["p-first", "p-ana", "p-zed"])
    expect(getPlayerEditorRows(db, OTHER_SQUAD, NOW).map((row) => row.puuid)).toEqual(["p-elsewhere"])
  })

  it("shows backfill queued and running with matches saved, only for this Squad's players", () => {
    const db = setup()
    db.insert(syncJobs).values({ kind: "backfill", puuid: "p-ana", status: "pending", createdAt: 1 }).run()
    expect(getPlayerEditorRows(db, SQUAD, NOW)[1]).toMatchObject({ status: "queued" })
    db.update(syncJobs).set({ status: "running", progress: { page: 2, matchesSaved: 20 } }).run()
    expect(getPlayerEditorRows(db, SQUAD, NOW)[1]).toMatchObject({ status: "backfilling", saved: 20 })
    expect(getPlayerEditorRows(db, OTHER_SQUAD, NOW)[0]).toMatchObject({ status: "active" })
  })

  it("applies this Squad's queued jobs before the worker runs them, not another Squad's", () => {
    const db = setup()
    queueRemovePlayer(db, SQUAD, "p-ana", NOW)
    db.insert(syncJobs).values({ kind: "remove_player", squadId: OTHER_SQUAD, puuid: "p-first", status: "pending", createdAt: NOW }).run()
    const rows = getPlayerEditorRows(db, SQUAD, NOW)
    expect(rows.map((row) => [row.riotId, row.status])).toEqual([["First#0001", "active"], ["ana#4040", "removed"]])
    expect(rows[1].removedAt).toBe(NOW)
  })

  it("shows a pending add as looking up, and a pending Undo as active again", () => {
    const db = setup()
    queueAddPlayer(db, SQUAD, "new#1234", "na", NOW)
    expect(getPlayerEditorRows(db, SQUAD, NOW).at(-1)).toMatchObject({ riotId: "new#1234", region: "na", status: "looking-up", puuid: null })
    expect(getPlayerEditorRows(db, OTHER_SQUAD, NOW).some((row) => row.status === "looking-up")).toBe(false)
    removeFromSquad(db, "p-ana", NOW - 1000)
    expect(getPlayerEditorRows(db, SQUAD, NOW).find((row) => row.puuid === "p-ana")).toMatchObject({ status: "removed" })
    queueUndoRemove(db, SQUAD, "p-ana", NOW)
    expect(getPlayerEditorRows(db, SQUAD, NOW).find((row) => row.puuid === "p-ana")).toMatchObject({ status: "active" })
  })

  it("hides players removed from this Squad longer than 24 h ago", () => {
    const db = setup()
    removeFromSquad(db, "p-ana", NOW - UNDO_WINDOW_MS - 1)
    expect(getPlayerEditorRows(db, SQUAD, NOW).map((row) => row.puuid)).toEqual(["p-first"])
  })

  it("turns a recent failed add into an error row of this Squad only, and drops it once the Riot ID exists", () => {
    const db = setup()
    db.insert(syncJobs).values({ kind: "add_player", squadId: SQUAD, payload: { riotId: "ghost#0000", region: "eu" }, status: "failed", error: "could not find ghost#0000", createdAt: NOW - 1000, finishedAt: NOW - 500 }).run()
    expect(getPlayerEditorRows(db, SQUAD, NOW).at(-1)).toMatchObject({ status: "error", message: "Could not find ghost#0000 in EU. Nothing was changed." })
    expect(getPlayerEditorRows(db, OTHER_SQUAD, NOW).some((row) => row.status === "error")).toBe(false)
    expect(getPlayerEditorRows(db, SQUAD, NOW + 11 * 60_000).some((row) => row.status === "error")).toBe(false)
    db.insert(players).values({ puuid: "p-ghost", riotId: "Ghost#0000", region: "eu" }).run()
    db.insert(squadPlayers).values({ squadId: SQUAD, puuid: "p-ghost", addedAt: 9 }).run()
    expect(getPlayerEditorRows(db, SQUAD, NOW).some((row) => row.status === "error")).toBe(false)
  })
})

describe("queueAddPlayer", () => {
  it("queues an add_player job for the Squad with the trimmed Riot ID and lower-case region", () => {
    const db = setup()
    expect(queueAddPlayer(db, SQUAD, "  new#1234 ", "NA", NOW)).toEqual({ ok: true })
    expect(jobs(db)[0]).toMatchObject({ kind: "add_player", squadId: SQUAD, status: "pending", payload: { riotId: "new#1234", region: "na" } })
  })
  it("rejects bad input at the boundary and queues nothing", () => {
    const db = setup()
    expect(queueAddPlayer(db, SQUAD, "nope", "eu", NOW)).toMatchObject({ ok: false })
    expect(queueAddPlayer(db, SQUAD, "", "eu", NOW)).toMatchObject({ ok: false })
    expect(queueAddPlayer(db, SQUAD, "new#1234", "mars", NOW)).toMatchObject({ ok: false })
    expect(queueAddPlayer(db, SQUAD, 42, "eu", NOW)).toMatchObject({ ok: false })
    expect(jobs(db)).toHaveLength(0)
  })
  it("rejects duplicates (any case), and points removed players to Undo", () => {
    const db = setup()
    expect(queueAddPlayer(db, SQUAD, "ANA#4040", "eu", NOW)).toEqual({ ok: false, error: "ana#4040 is already a Tracked Player." })
    removeFromSquad(db, "p-ana", NOW - 1)
    expect(queueAddPlayer(db, SQUAD, "ana#4040", "eu", NOW)).toEqual({ ok: false, error: "ana#4040 was removed. Use Undo in the list to keep their Matches." })
    expect(jobs(db)).toHaveLength(0)
  })
  it("allows adding a player another Squad tracks", () => {
    const db = setup()
    expect(queueAddPlayer(db, SQUAD, "elsewhere#0009", "eu", NOW)).toEqual({ ok: true })
  })
  it("rejects a Riot ID that is already waiting for lookup", () => {
    const db = setup()
    queueAddPlayer(db, SQUAD, "new#1234", "eu", NOW)
    expect(queueAddPlayer(db, SQUAD, "NEW#1234", "eu", NOW)).toMatchObject({ ok: false })
    expect(jobs(db)).toHaveLength(1)
  })
})

describe("queueRemovePlayer / queueUndoRemove", () => {
  it("queues a remove for the Squad", () => {
    const db = setup()
    expect(queueRemovePlayer(db, SQUAD, "p-ana", NOW)).toEqual({ ok: true })
    expect(jobs(db)[0]).toMatchObject({ kind: "remove_player", squadId: SQUAD, puuid: "p-ana" })
  })
  it("refuses to remove the only Tracked Player", () => {
    const db = setup()
    db.delete(squadPlayers).where(eq(squadPlayers.puuid, "p-ana")).run()
    expect(queueRemovePlayer(db, SQUAD, "p-first", NOW)).toMatchObject({ ok: false, error: expect.stringContaining("only Tracked Player") })
    expect(jobs(db)).toHaveLength(0)
  })
  it("refuses unknown puuids, another Squad's player and bad types", () => {
    const db = setup()
    expect(queueRemovePlayer(db, SQUAD, "nobody", NOW)).toMatchObject({ ok: false })
    expect(queueRemovePlayer(db, SQUAD, "p-elsewhere", NOW)).toMatchObject({ ok: false })
    expect(queueRemovePlayer(db, SQUAD, undefined, NOW)).toMatchObject({ ok: false })
    expect(queueUndoRemove(db, SQUAD, "p-ana", NOW)).toMatchObject({ ok: false }) // not removed
    expect(jobs(db)).toHaveLength(0)
  })
  it("queues undo as an add_player for the removed Riot ID in its region", () => {
    const db = setup()
    removeFromSquad(db, "p-ana", NOW - 5)
    expect(queueUndoRemove(db, SQUAD, "p-ana", NOW)).toEqual({ ok: true })
    expect(jobs(db)[0]).toMatchObject({ kind: "add_player", squadId: SQUAD, payload: { riotId: "ana#4040", region: "eu" } })
  })
})
