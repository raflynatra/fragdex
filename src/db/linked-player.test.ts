import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { eq, sql } from "drizzle-orm"
import { migrate } from "drizzle-orm/better-sqlite3/migrator"
import { beforeEach, describe, expect, it } from "vitest"
import { purgePlayer, REMOVAL_GRACE_MS } from "@/worker/purge"
import { setLinkedPlayer } from "./account"
import { migrateDatabase, openDatabase } from "./connection"
import { players, squadMembers, squadPlayers, squads, users } from "./schema"
import { claimUnownedSquad, getLinkedPlayer } from "./squads"

const NOW = Date.parse("2026-12-22T12:00:00Z")
let db: ReturnType<typeof openDatabase>["db"]

function seed(database: typeof db) {
  for (const id of ["ann", "bob", "cat"]) database.insert(users).values({ id, name: id, email: `${id}@example.test`, createdAt: new Date(NOW), updatedAt: new Date(NOW) }).run()
  database.insert(squads).values([{ id: 1, name: "One", slug: "one", createdAt: NOW }, { id: 2, name: "Two", slug: "two", createdAt: NOW }]).run()
  for (const puuid of ["p1", "p2"]) database.run(sql`insert into players (puuid, riot_id, region) values (${puuid}, ${`${puuid}#EU`}, 'eu')`) // raw: the migration test seeds a schema older than Drizzle's
  database.insert(squadPlayers).values([{ squadId: 1, puuid: "p1", addedAt: NOW }, { squadId: 1, puuid: "p2", addedAt: NOW }, { squadId: 2, puuid: "p1", addedAt: NOW }]).run()
}
const member = (userId: string, linkedPuuid: string | null = null, squadId = 1, joinedAt = NOW) => ({ squadId, userId, role: "member" as const, linkedPuuid, joinedAt })
const storedLinks = () => db.select().from(squadMembers).all().map((row) => `${row.squadId}:${row.userId}:${row.linkedPuuid}`).sort()

beforeEach(() => {
  db = openDatabase(":memory:").db
})

it("the migration keeps the earliest-joined person's link (equal join times: lowest user id) and clears the rest", () => {
  const folder = mkdtempSync(join(tmpdir(), "fragdex-migration-"))
  try {
    cpSync("drizzle", folder, { recursive: true })
    const journalPath = join(folder, "meta", "_journal.json")
    const journal = JSON.parse(readFileSync(journalPath, "utf8")) as { entries: { tag: string }[] }
    writeFileSync(journalPath, JSON.stringify({ ...journal, entries: journal.entries.slice(0, journal.entries.findIndex((entry) => entry.tag === "0009_unique_linked_player")) }))
    migrate(db, { migrationsFolder: folder })
    seed(db)
    db.insert(squadMembers).values([
      member("ann", "p1", 1, NOW + 2), member("bob", "p1", 1, NOW + 1), member("cat", "p1", 1, NOW + 3), // bob joined first
      member("cat", "p1", 2), member("bob", "p1", 2), // equal join times
      member("ann", null, 2),
    ]).run()
    migrateDatabase(db)
    expect(storedLinks()).toEqual(["1:ann:null", "1:bob:p1", "1:cat:null", "2:ann:null", "2:bob:p1", "2:cat:null"])
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})

describe("one person per player", () => {
  beforeEach(() => {
    migrateDatabase(db)
    seed(db)
  })
  const setStatus = (status: "active" | "removed") => db.update(squadPlayers).set({ status, removedAt: status === "removed" ? NOW : null }).where(eq(squadPlayers.puuid, "p1")).run()

  it("is a database constraint per Squad, with any number of unlinked people", () => {
    db.insert(squadMembers).values([member("ann", "p1"), member("bob"), member("cat"), member("bob", "p1", 2)]).run()
    expect(() => db.update(squadMembers).set({ linkedPuuid: "p1" }).where(eq(squadMembers.userId, "cat")).run()).toThrow()
  })

  it("tells the loser someone else has the player, and allows a swap after unlinking", () => {
    db.insert(squadMembers).values([member("ann", "p1"), member("bob", "p2")]).run()
    expect(setLinkedPlayer(db, 1, "bob", "p1")).toEqual({ ok: false, error: expect.stringContaining("already linked") })
    expect(getLinkedPlayer(db, 1, "bob")).toBe("p2")
    for (const [userId, puuid] of [["ann", null], ["bob", "p1"], ["ann", "p2"]] as const) expect(setLinkedPlayer(db, 1, userId, puuid)).toEqual({ ok: true })
    expect([getLinkedPlayer(db, 1, "ann"), getLinkedPlayer(db, 1, "bob")]).toEqual(["p2", "p1"])
  })

  it("hides a removed player's link, lets its holder move on, and Undo brings it back without a double link", () => {
    db.insert(squadMembers).values([member("ann", "p1"), member("bob")]).run()
    setStatus("removed")
    expect(getLinkedPlayer(db, 1, "ann")).toBeNull()
    expect(setLinkedPlayer(db, 1, "bob", "p1")).toEqual({ ok: false, error: expect.any(String) }) // nobody can take a removed player
    setStatus("active")
    expect(getLinkedPlayer(db, 1, "ann")).toBe("p1")
    setStatus("removed")
    expect(setLinkedPlayer(db, 1, "ann", "p2")).toEqual({ ok: true })
    setStatus("active")
    expect(setLinkedPlayer(db, 1, "bob", "p1")).toEqual({ ok: true })
  })

  it("clears the links when the player is purged, so a later re-add starts unlinked", () => {
    db.insert(squadMembers).values([member("ann", "p1"), member("bob", "p1", 2), member("cat", "p2")]).run()
    db.update(players).set({ status: "removed", removedAt: NOW }).where(eq(players.puuid, "p1")).run()
    expect(purgePlayer(db, "p1", () => NOW + REMOVAL_GRACE_MS)).toBe(true)
    expect(storedLinks()).toEqual(["1:ann:null", "1:cat:p2", "2:bob:null"])
  })

  it("the Operator claim leaves someone else's link alone instead of failing", () => {
    db.update(players).set({ isAdmin: true }).where(eq(players.puuid, "p1")).run()
    db.insert(squadMembers).values([member("bob", "p1"), member("ann", "p2")]).run()
    expect(claimUnownedSquad(db, "ann", NOW)).toBe(true)
    expect(storedLinks()).toEqual(["1:ann:p2", "1:bob:p1"])
  })
})
