import { eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { players, syncJobs } from "@/db/schema"
import { UNDO_WINDOW_MS } from "@/lib/tracked-player-input"
import { getPlayerEditorRows, queueAddPlayer, queueRemovePlayer, queueSetAdmin, queueUndoRemove } from "./player-editor"

const NOW = 1_000_000_000_000

function setup() {
  const { db } = openDatabase(":memory:")
  migrateDatabase(db)
  db.insert(players).values([
    { puuid: "p-admin", riotId: "Admin#0001", region: "eu", isAdmin: true },
    { puuid: "p-ana", riotId: "ana#4040", region: "eu" },
  ]).run()
  return db
}
const jobs = (db: ReturnType<typeof setup>) => db.select().from(syncJobs).all()

describe("getPlayerEditorRows", () => {
  it("lists admin first, then players in add order", () => {
    const db = setup()
    db.insert(players).values({ puuid: "p-zed", riotId: "Zed#0003", region: "na" }).run()
    expect(getPlayerEditorRows(db, NOW).map((row) => row.puuid)).toEqual(["p-admin", "p-ana", "p-zed"])
  })

  it("shows backfill queued and running with matches saved", () => {
    const db = setup()
    db.insert(syncJobs).values({ kind: "backfill", puuid: "p-ana", status: "pending", createdAt: 1 }).run()
    expect(getPlayerEditorRows(db, NOW)[1]).toMatchObject({ status: "queued" })
    db.update(syncJobs).set({ status: "running", progress: { page: 2, matchesSaved: 20 } }).run()
    expect(getPlayerEditorRows(db, NOW)[1]).toMatchObject({ status: "backfilling", saved: 20 })
  })

  it("applies queued jobs before the worker runs them", () => {
    const db = setup()
    queueSetAdmin(db, "p-ana", NOW)
    queueRemovePlayer(db, "p-admin", NOW) // allowed: the queued set_admin already moved the admin to ana
    const rows = getPlayerEditorRows(db, NOW)
    expect(rows.map((row) => [row.riotId, row.isAdmin, row.status])).toEqual([["ana#4040", true, "active"], ["Admin#0001", false, "removed"]])
    expect(rows[1].removedAt).toBe(NOW)
  })

  it("shows a pending add as looking up, and a pending Undo as active again", () => {
    const db = setup()
    queueAddPlayer(db, "new#1234", "na", NOW)
    expect(getPlayerEditorRows(db, NOW).at(-1)).toMatchObject({ riotId: "new#1234", region: "na", status: "looking-up", puuid: null })
    db.update(players).set({ status: "removed", removedAt: NOW - 1000 }).where(eq(players.puuid, "p-ana")).run()
    expect(getPlayerEditorRows(db, NOW).find((row) => row.puuid === "p-ana")).toMatchObject({ status: "removed" })
    queueUndoRemove(db, "p-ana", NOW)
    expect(getPlayerEditorRows(db, NOW).find((row) => row.puuid === "p-ana")).toMatchObject({ status: "active" })
  })

  it("hides players removed longer than 24 h ago", () => {
    const db = setup()
    db.update(players).set({ status: "removed", removedAt: NOW - UNDO_WINDOW_MS - 1 }).where(eq(players.puuid, "p-ana")).run()
    expect(getPlayerEditorRows(db, NOW).map((row) => row.puuid)).toEqual(["p-admin"])
  })

  it("turns a recent failed add into an error row, and drops it once the Riot ID exists", () => {
    const db = setup()
    db.insert(syncJobs).values({ kind: "add_player", payload: { riotId: "ghost#0000", region: "eu" }, status: "failed", error: "could not find ghost#0000", createdAt: NOW - 1000, finishedAt: NOW - 500 }).run()
    expect(getPlayerEditorRows(db, NOW).at(-1)).toMatchObject({ status: "error", message: "Could not find ghost#0000 in EU. Nothing was changed." })
    expect(getPlayerEditorRows(db, NOW + 11 * 60_000).some((row) => row.status === "error")).toBe(false)
    db.insert(players).values({ puuid: "p-ghost", riotId: "Ghost#0000", region: "eu" }).run()
    expect(getPlayerEditorRows(db, NOW).some((row) => row.status === "error")).toBe(false)
  })
})

describe("queueAddPlayer", () => {
  it("queues an add_player job with the trimmed Riot ID and lower-case region", () => {
    const db = setup()
    expect(queueAddPlayer(db, "  new#1234 ", "NA", NOW)).toEqual({ ok: true })
    expect(jobs(db)[0]).toMatchObject({ kind: "add_player", status: "pending", payload: { riotId: "new#1234", region: "na" } })
  })
  it("rejects bad input at the boundary and queues nothing", () => {
    const db = setup()
    expect(queueAddPlayer(db, "nope", "eu", NOW)).toMatchObject({ ok: false })
    expect(queueAddPlayer(db, "", "eu", NOW)).toMatchObject({ ok: false })
    expect(queueAddPlayer(db, "new#1234", "mars", NOW)).toMatchObject({ ok: false })
    expect(queueAddPlayer(db, 42, "eu", NOW)).toMatchObject({ ok: false })
    expect(jobs(db)).toHaveLength(0)
  })
  it("rejects duplicates (any case), and points removed players to Undo", () => {
    const db = setup()
    expect(queueAddPlayer(db, "ANA#4040", "eu", NOW)).toEqual({ ok: false, error: "ana#4040 is already a Tracked Player." })
    db.update(players).set({ status: "removed", removedAt: NOW - 1 }).where(eq(players.puuid, "p-ana")).run()
    expect(queueAddPlayer(db, "ana#4040", "eu", NOW)).toEqual({ ok: false, error: "ana#4040 was removed. Use Undo in the list to keep their Matches." })
    expect(jobs(db)).toHaveLength(0)
  })
  it("rejects a Riot ID that is already waiting for lookup", () => {
    const db = setup()
    queueAddPlayer(db, "new#1234", "eu", NOW)
    expect(queueAddPlayer(db, "NEW#1234", "eu", NOW)).toMatchObject({ ok: false })
    expect(jobs(db)).toHaveLength(1)
  })
})

describe("queueRemovePlayer / queueSetAdmin / queueUndoRemove", () => {
  it("queues a remove for a non-admin", () => {
    const db = setup()
    expect(queueRemovePlayer(db, "p-ana", NOW)).toEqual({ ok: true })
    expect(jobs(db)[0]).toMatchObject({ kind: "remove_player", puuid: "p-ana" })
  })
  it("refuses to remove the admin while others remain, and the only player", () => {
    const db = setup()
    expect(queueRemovePlayer(db, "p-admin", NOW)).toMatchObject({ ok: false, error: expect.stringContaining("is the admin") })
    db.delete(players).where(eq(players.puuid, "p-ana")).run()
    expect(queueRemovePlayer(db, "p-admin", NOW)).toMatchObject({ ok: false, error: expect.stringContaining("only Tracked Player") })
    expect(jobs(db)).toHaveLength(0)
  })
  it("refuses unknown puuids and bad types", () => {
    const db = setup()
    expect(queueRemovePlayer(db, "nobody", NOW)).toMatchObject({ ok: false })
    expect(queueSetAdmin(db, undefined, NOW)).toMatchObject({ ok: false })
    expect(queueUndoRemove(db, "p-ana", NOW)).toMatchObject({ ok: false }) // not removed
  })
  it("queues set_admin and undo (add_player for the removed Riot ID in its region)", () => {
    const db = setup()
    expect(queueSetAdmin(db, "p-ana", NOW)).toEqual({ ok: true })
    db.delete(syncJobs).run()
    db.update(players).set({ status: "removed", removedAt: NOW - 5 }).where(eq(players.puuid, "p-ana")).run()
    expect(queueUndoRemove(db, "p-ana", NOW)).toEqual({ ok: true })
    expect(jobs(db)[0]).toMatchObject({ kind: "add_player", payload: { riotId: "ana#4040", region: "eu" } })
  })
})
