import { rmSync } from "node:fs"
import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, it } from "vitest"
import { REMOVAL_GRACE_MS } from "@/worker/purge"
import { runPlayerJob } from "@/worker/player-jobs"
import { deleteAccount, leaveSquad, setLinkedPlayer } from "./account"
import { migrateDatabase, openDatabase } from "./connection"
import { acceptPlayerInvite, createPlayerInvite, getOrCreateInviteToken, getSquadNameByInviteToken, listInvitablePlayers, readPlayerInvite, regenerateInviteToken, removeMember, revokePlayerInvite, transferOwnership } from "./invites"
import { playerAliases, playerInvites, players, squadMembers, squadPlayers, squads, syncJobs, users } from "./schema"
import { claimUnownedSquad, queueDeleteSquad } from "./squads"

const NOW = Date.parse("2026-11-20T12:00:00Z")
let db: ReturnType<typeof openDatabase>["db"]

beforeEach(() => {
  db = openDatabase(":memory:").db
  migrateDatabase(db)
  for (const id of ["owner", "member", "joiner", "second"]) db.insert(users).values({ id, name: id, email: `${id}@example.test`, createdAt: new Date(NOW), updatedAt: new Date(NOW) }).run()
  db.insert(squads).values([{ id: 1, name: "Alpha", slug: "alpha", ownerUserId: "owner", createdAt: NOW }, { id: 2, name: "Beta", slug: "beta", ownerUserId: "owner", createdAt: NOW }]).run()
  db.insert(squadMembers).values([{ squadId: 1, userId: "owner", role: "owner", joinedAt: NOW }, { squadId: 1, userId: "member", role: "member", joinedAt: NOW }]).run()
  for (const puuid of ["p1", "p2"]) {
    db.insert(players).values({ puuid, riotId: `${puuid}#EU`, region: "eu" }).run()
    db.insert(playerAliases).values({ puuid, riotId: `${puuid}#eu`, lastSeenAt: NOW }).run()
    db.insert(squadPlayers).values({ squadId: 1, puuid, addedAt: NOW }).run()
  }
})

const tokenFor = (puuid: string) => db.select().from(playerInvites).where(eq(playerInvites.puuid, puuid)).get()?.token
const invite = (puuid = "p1") => {
  expect(createPlayerInvite(db, 1, puuid, NOW)).toEqual({ ok: true })
  return tokenFor(puuid)!
}
const membership = (userId: string) => db.select().from(squadMembers).where(eq(squadMembers.userId, userId)).get()
const statusFor = (userId: string, token: string) => readPlayerInvite(db, userId, token).status
const runJob = (kind: "add_player" | "remove_player", at: number) => {
  const job = db.insert(syncJobs).values({ kind, squadId: 1, status: "pending", createdAt: at, ...(kind === "add_player" ? { payload: { riotId: "p1#EU", region: "eu" } } : { puuid: "p1" }) }).returning().get()
  return runPlayerJob(db, {} as Parameters<typeof runPlayerJob>[1], job.id, () => at) // a known player needs no API call
}

describe("creating and revoking", () => {
  it("gives a 128-bit URL-safe token, one unused link per player, replaced by a new one", () => {
    const first = invite()
    expect(first).toMatch(/^[A-Za-z0-9_-]{22}$/)
    const second = invite()
    expect(second).not.toBe(first)
    expect(db.select().from(playerInvites).all()).toHaveLength(1)
    expect(statusFor("joiner", first)).toBe("invalid")
    expect(() => db.insert(playerInvites).values({ squadId: 1, puuid: "p1", token: "another", createdAt: NOW }).run()).toThrow()
  })

  it("is only for an active Tracked Player of this Squad that nobody is linked to", () => {
    setLinkedPlayer(db, 1, "member", "p2")
    for (const [squadId, puuid] of [[1, "p2"], [1, "nobody"], [2, "p1"], [1, { puuid: "p1" } as unknown as string]] as const) {
      expect(createPlayerInvite(db, squadId, puuid)).toEqual({ ok: false, error: expect.any(String) })
    }
    invite()
    expect(listInvitablePlayers(db, 1)).toEqual([{ puuid: "p1", riotId: "p1#EU", token: tokenFor("p1") }])
  })

  it("revokes only this Squad's link", () => {
    const token = invite()
    expect(revokePlayerInvite(db, 2, "p1")).toEqual({ ok: false, error: expect.any(String) })
    expect(statusFor("joiner", token)).toBe("joinable")
    expect(revokePlayerInvite(db, 1, "p1")).toEqual({ ok: true })
    expect(statusFor("joiner", token)).toBe("invalid")
    expect(getSquadNameByInviteToken(db, token)).toBeNull()
  })

  it("keeps working when the group link is regenerated", () => {
    getOrCreateInviteToken(db, 1)
    const token = invite()
    regenerateInviteToken(db, 1)
    expect(statusFor("joiner", token)).toBe("joinable")
  })
})

describe("opening a personal link", () => {
  it("shows a signed-out visitor the Squad name only, and reading never uses the link", () => {
    const token = invite()
    expect(getSquadNameByInviteToken(db, token)).toBe("Alpha")
    expect(statusFor("joiner", token)).toBe("joinable")
    expect(membership("joiner")).toBeUndefined()
    expect(tokenFor("p1")).toBe(token)
  })

  it("joins a new person, links them and uses the link up; a second person is not joined", () => {
    const token = invite()
    expect(acceptPlayerInvite(db, "joiner", token, NOW + 5)).toMatchObject({ status: "joinable", slug: "alpha" })
    expect(membership("joiner")).toMatchObject({ role: "member", linkedPuuid: "p1", joinedAt: NOW + 5 })
    expect(acceptPlayerInvite(db, "second", token)).toEqual({ status: "invalid" })
    expect(membership("second")).toBeUndefined()
    expect(statusFor("joiner", token)).toBe("invalid")
    expect(getSquadNameByInviteToken(db, token)).toBeNull()
  })

  it("lets exactly one of two connections in", () => {
    const directory = `data/invite-race-${process.pid}.db`
    const first = openDatabase(directory)
    const other = openDatabase(directory)
    try {
      migrateDatabase(first.db)
      for (const id of ["a", "b"]) first.db.insert(users).values({ id, name: id, email: `${id}@race.test`, createdAt: new Date(NOW), updatedAt: new Date(NOW) }).run()
      first.db.insert(squads).values({ id: 1, name: "Race", slug: "race", createdAt: NOW }).run()
      first.db.insert(players).values({ puuid: "p1", riotId: "p1#EU", region: "eu" }).run()
      first.db.insert(squadPlayers).values({ squadId: 1, puuid: "p1", addedAt: NOW }).run()
      createPlayerInvite(first.db, 1, "p1")
      const token = first.db.select().from(playerInvites).get()!.token
      // Both pages saw a usable link before either one used it.
      expect([readPlayerInvite(first.db, "a", token).status, readPlayerInvite(other.db, "b", token).status]).toEqual(["joinable", "joinable"])
      expect([acceptPlayerInvite(first.db, "a", token).status, acceptPlayerInvite(other.db, "b", token).status]).toEqual(["joinable", "invalid"])
      expect(first.db.select().from(squadMembers).all().map((member) => member.userId)).toEqual(["a"])
    } finally {
      first.sqlite.close()
      other.sqlite.close()
      for (const suffix of ["", "-wal", "-shm"]) rmSync(directory + suffix, { force: true })
    }
  })

  it("links a Member who has no Linked Player, or only a removed one", () => {
    const token = invite()
    expect(acceptPlayerInvite(db, "member", token).status).toBe("joinable")
    expect(membership("member")).toMatchObject({ role: "member", linkedPuuid: "p1", joinedAt: NOW })
    db.update(squadPlayers).set({ status: "removed", removedAt: NOW }).where(eq(squadPlayers.puuid, "p1")).run()
    expect(acceptPlayerInvite(db, "member", invite("p2")).status).toBe("joinable")
    expect(membership("member")!.linkedPuuid).toBe("p2")
  })

  it("changes nothing for a Member linked to another player or an Owner", () => {
    const token = invite()
    setLinkedPlayer(db, 1, "member", "p2")
    expect(acceptPlayerInvite(db, "member", token).status).toBe("linked-elsewhere")
    expect(acceptPlayerInvite(db, "owner", token).status).toBe("owner") // an unlinked Owner
    expect([membership("member")!.linkedPuuid, membership("owner")!.linkedPuuid, tokenFor("p1")]).toEqual(["p2", null, token])
  })
})

describe("a link's life", () => {
  it.each([
    ["the Owner unlinks them", () => setLinkedPlayer(db, 1, "member", null)],
    ["the Owner moves them to another player", () => setLinkedPlayer(db, 1, "member", "p2")],
    ["they are removed from the Squad", () => removeMember(db, 1, "member")],
    ["they leave", () => leaveSquad(db, 1, "member")],
    ["they delete their account", () => deleteAccount(db, "member")],
  ])("stays dead after its player was linked to someone and %s", (_name, unlink) => {
    const token = invite()
    setLinkedPlayer(db, 1, "member", "p1")
    expect(statusFor("joiner", token)).toBe("invalid")
    expect(getSquadNameByInviteToken(db, token)).toBeNull()
    unlink()
    expect(statusFor("joiner", token)).toBe("invalid")
    expect(tokenFor("p1")).toBeUndefined()
  })

  it("is invalid for the person who was linked to its player by hand", () => {
    const token = invite()
    setLinkedPlayer(db, 1, "member", "p1")
    expect(acceptPlayerInvite(db, "member", token)).toEqual({ status: "invalid" })
  })

  it("is kept when linking fails", () => {
    setLinkedPlayer(db, 1, "member", "p1")
    db.insert(playerInvites).values({ squadId: 1, puuid: "p1", token: "kept", createdAt: NOW }).run() // no real path: proves a failure deletes nothing
    expect(setLinkedPlayer(db, 1, "owner", "p1")).toEqual({ ok: false, error: expect.stringContaining("already linked") })
    expect(setLinkedPlayer(db, 1, "joiner", "p1")).toEqual({ ok: false, error: expect.any(String) }) // not in the Squad
    expect(tokenFor("p1")).toBe("kept")
  })

  it("is deleted when the Operator claim links its player", () => {
    db.update(squads).set({ ownerUserId: null }).where(eq(squads.id, 1)).run()
    db.update(players).set({ isAdmin: true }).where(eq(players.puuid, "p1")).run()
    invite()
    expect(claimUnownedSquad(db, "joiner", NOW)).toBe(true)
    expect(membership("joiner")?.linkedPuuid).toBe("p1")
    expect(tokenFor("p1")).toBeUndefined()
  })

  it("is deleted when the player is removed, and an undo doesn't bring it back; another Squad's link stays", async () => {
    db.insert(squadPlayers).values({ squadId: 2, puuid: "p1", addedAt: NOW }).run()
    createPlayerInvite(db, 2, "p1", NOW)
    const otherSquadToken = tokenFor("p1")!
    invite()
    const token = db.select().from(playerInvites).where(eq(playerInvites.squadId, 1)).get()!.token // tokenFor is ambiguous with two Squads
    const tokensLeft = () => db.select().from(playerInvites).all().map((playerInvite) => playerInvite.token)
    expect(tokensLeft()).toHaveLength(2)
    await runJob("remove_player", NOW)
    expect(tokensLeft()).toEqual([otherSquadToken])
    await runJob("add_player", NOW + REMOVAL_GRACE_MS - 1)
    expect(statusFor("joiner", token)).toBe("invalid")
    expect(tokensLeft()).toEqual([otherSquadToken])
  })

  it("is deleted when it was created while the removal was still queued", async () => {
    const job = db.insert(syncJobs).values({ kind: "remove_player", squadId: 1, puuid: "p1", status: "pending", createdAt: NOW }).returning().get()
    const token = invite()
    await runPlayerJob(db, {} as Parameters<typeof runPlayerJob>[1], job.id, () => NOW)
    expect(statusFor("joiner", token)).toBe("invalid")
    expect(tokenFor("p1")).toBeUndefined()
    expect(createPlayerInvite(db, 1, "p1", NOW)).toEqual({ ok: false, error: expect.any(String) })
  })

  it("is kept when the Owner transfers the Squad", () => {
    const token = invite()
    expect(transferOwnership(db, 1, "owner", "member")).toBe(true)
    expect(tokenFor("p1")).toBe(token)
    expect(statusFor("joiner", token)).toBe("joinable")
  })

  it("is deleted as soon as the Squad is", () => {
    const token = invite()
    queueDeleteSquad(db, 1)
    expect(db.select().from(playerInvites).all()).toEqual([])
    expect(statusFor("joiner", token)).toBe("invalid")
  })
})
