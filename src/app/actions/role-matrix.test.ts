import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { E2E_AUTH_ENV, E2E_KEY_ENCRYPTION_SECRET } from "../../../e2e/auth-env"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { players, squadApiKeys, squadMembers, squadPlayers, squads, syncJobs, users } from "@/db/schema"

// The seam: a mocked session (who is signed in) and one in-memory database shared by the actions.
const harness = vi.hoisted(() => ({ userId: null as string | null, database: null as unknown }))
vi.mock("@/lib/session", () => ({
  requireUser: async () => {
    if (!harness.userId) throw new Error("redirected to sign-in")
    return { id: harness.userId }
  },
  requireUserForAction: async () => {
    if (!harness.userId) throw new Error("Not signed in")
    return { id: harness.userId }
  },
}))
vi.mock("@/db/connection", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/db/connection")>()
  return { ...original, openDatabase: (path?: string) => (path ? original.openDatabase(path) : { db: harness.database, sqlite: { close() {} } }) }
})
vi.mock("next/cache", () => ({ revalidatePath: () => {} }))
vi.mock("next/headers", () => ({ cookies: async () => ({ set: () => {} }) }))

import * as account from "./account"
import * as apiKeys from "./api-keys"
import * as inviteActions from "./invites"
import * as linkBanner from "./link-banner"
import * as members from "./members"
import * as playerActions from "./players"
import * as squadProfile from "./squad-profile"
import * as squadActions from "./squads"
import * as sync from "./sync"

// ADR-006: every action re-checks its caller. Who may call what, from docs/architecture/adr/006 and 007 and the glossary:
// - Member actions: any Member or the Owner of that Squad. The Operator has no Squad-level override, so with no membership they are a non-member.
// - Owner actions: the Squad's Owner only.
// - createSquad / setCanCreateSquads: the Operator only here (Creators are not one of the five roles). deleteAccount: any signed-in User.
type Role = "signedOut" | "nonMember" | "member" | "owner" | "operator"
const ROLES: Role[] = ["signedOut", "nonMember", "member", "owner", "operator"]
const USER_ID_BY_ROLE: Record<Role, string | null> = { signedOut: null, nonMember: "outsider", member: "member", owner: "owner", operator: "operator" }

const SQUAD = "squad"
const ONLY: Record<string, Role[]> = {
  everyone: ["nonMember", "member", "owner", "operator"],
  members: ["member", "owner"],
  owner: ["owner"],
  operator: ["operator"],
}
const MATRIX: { action: string; run: () => Promise<unknown>; allowed: Role[] }[] = [
  { action: "acceptPersonalInvite", run: () => inviteActions.acceptPersonalInvite(new FormData()), allowed: ONLY.everyone },
  { action: "createPlayerInviteLink", run: () => members.createPlayerInviteLink(SQUAD, "p1"), allowed: ONLY.owner },
  { action: "revokePlayerInviteLink", run: () => members.revokePlayerInviteLink(SQUAD, "p1"), allowed: ONLY.owner },
  { action: "leaveSquad", run: () => account.leaveSquad(SQUAD), allowed: ONLY.members },
  { action: "deleteAccount", run: () => account.deleteAccount(), allowed: ONLY.everyone },
  { action: "saveApiKey", run: () => apiKeys.saveApiKey(SQUAD, "HDEV-key"), allowed: ONLY.owner },
  { action: "removeApiKey", run: () => apiKeys.removeApiKey(SQUAD), allowed: ONLY.owner },
  { action: "dismissLinkBanner", run: () => linkBanner.dismissLinkBanner(SQUAD), allowed: ONLY.members },
  { action: "regenerateInviteLink", run: () => members.regenerateInviteLink(SQUAD), allowed: ONLY.owner },
  { action: "setMemberLinkedPlayer", run: () => members.setMemberLinkedPlayer(SQUAD, "member", "p1"), allowed: ONLY.owner },
  { action: "removeSquadMember", run: () => members.removeSquadMember(SQUAD, "other"), allowed: ONLY.owner },
  { action: "transferSquadOwnership", run: () => members.transferSquadOwnership(SQUAD, "other"), allowed: ONLY.owner },
  { action: "addPlayer", run: () => playerActions.addPlayer(SQUAD, "New#EUW", "eu"), allowed: ONLY.owner },
  { action: "removePlayer", run: () => playerActions.removePlayer(SQUAD, "p1"), allowed: ONLY.owner },
  { action: "undoRemovePlayer", run: () => playerActions.undoRemovePlayer(SQUAD, "p1"), allowed: ONLY.owner },
  { action: "renameSquad", run: () => squadProfile.renameSquad(SQUAD, "Renamed"), allowed: ONLY.owner },
  { action: "changeSquadSlug", run: () => squadProfile.changeSquadSlug(SQUAD, "renamed"), allowed: ONLY.owner },
  { action: "deleteSquad", run: () => squadProfile.deleteSquad(SQUAD, "Squad"), allowed: ONLY.owner },
  { action: "createSquad", run: () => squadActions.createSquad("Brand New"), allowed: ONLY.operator },
  { action: "setCanCreateSquads", run: () => squadActions.setCanCreateSquads("other", true), allowed: ONLY.operator },
  { action: "requestSync", run: () => sync.requestSync(SQUAD), allowed: ONLY.members },
  { action: "readLatestJobMarker", run: () => sync.readLatestJobMarker(SQUAD), allowed: ONLY.members },
]

const NOW = Date.parse("2026-11-20T12:00:00Z")
let db: ReturnType<typeof openDatabase>["db"]

beforeEach(() => {
  for (const [name, value] of Object.entries(E2E_AUTH_ENV)) vi.stubEnv(name, value)
  vi.stubEnv("KEY_ENCRYPTION_SECRET", E2E_KEY_ENCRYPTION_SECRET)
  db = openDatabase(":memory:").db
  migrateDatabase(db)
  harness.database = db
  for (const method of ["log", "info", "warn", "error", "debug"] as const) vi.spyOn(console, method).mockImplementation(() => {})
  const emails: Record<string, string> = { owner: "owner@example.test", member: "member@example.test", other: "other@example.test", outsider: "outsider@example.test", operator: E2E_AUTH_ENV.OPERATOR_EMAIL }
  for (const [id, email] of Object.entries(emails)) db.insert(users).values({ id, name: id, email, createdAt: new Date(NOW), updatedAt: new Date(NOW) }).run()
  db.insert(players).values({ puuid: "p1", riotId: "A#1", region: "eu" }).run()
  db.insert(squads).values({ id: 1, name: "Squad", slug: SQUAD, ownerUserId: "owner", createdAt: NOW }).run()
  db.insert(squadPlayers).values({ squadId: 1, puuid: "p1", addedAt: NOW }).run()
  db.insert(squadMembers).values([
    { squadId: 1, userId: "owner", role: "owner", joinedAt: NOW }, { squadId: 1, userId: "member", role: "member", joinedAt: NOW }, { squadId: 1, userId: "other", role: "member", joinedAt: NOW },
  ]).run()
  // A valid key, so addPlayer's own rule passes and only the role gate is under test.
  db.insert(squadApiKeys).values({ squadId: 1, ciphertext: "c", iv: "i", authTag: "t", last4: "1234", status: "valid" }).run()
})

const loggedText = () => (["log", "info", "warn", "error", "debug"] as const).flatMap((method) => vi.mocked(console[method]).mock.calls).flat().map(String).join("\n")
const snapshot = () => JSON.stringify([users, squads, squadMembers, squadPlayers, squadApiKeys, syncJobs].map((table) => db.select().from(table).all()))

it("logs no invite token or key when the Owner rotates the link and saves a key", async () => {
  harness.userId = "owner"
  await apiKeys.saveApiKey(SQUAD, "HDEV-key")
  const inviteToken = String((await members.regenerateInviteLink(SQUAD)) && db.select().from(squads).all()[0].inviteToken)
  expect(inviteToken.length).toBeGreaterThan(8)
  expect(loggedText()).not.toContain(inviteToken)
  expect(loggedText()).not.toContain("HDEV-key")
})

describe("server-action role matrix", () => {
  it("covers every exported server action", () => {
    const actionsDirectory = __dirname
    const exported = readdirSync(actionsDirectory)
      .filter((fileName) => /\.ts$/.test(fileName) && !/\.test\.ts$/.test(fileName))
      .flatMap((fileName) => [...readFileSync(join(actionsDirectory, fileName), "utf8").matchAll(/^export async function (\w+)/gm)].map((match) => match[1]))
    expect(MATRIX.map((entry) => entry.action).sort()).toEqual(exported.sort())
  })

  describe.each(MATRIX)("$action", ({ run, allowed }) => {
    it.each(ROLES)("%s", async (role) => {
      harness.userId = USER_ID_BY_ROLE[role]
      const before = snapshot()
      if (allowed.includes(role)) {
        await expect(run()).resolves.not.toThrow()
        expect(loggedText()).not.toContain("HDEV-key") // no key material in logs
      } else {
        await expect(run()).rejects.toThrow()
        expect(snapshot()).toBe(before) // a denied call changes nothing
      }
    })
  })
})
