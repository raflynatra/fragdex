import { type ChildProcess, spawn } from "node:child_process"
import { readFileSync } from "node:fs"
import { createServer, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import path from "node:path"
import { and, eq, ne } from "drizzle-orm"
import { openDatabase } from "@/db/connection"
import { playerAliases, players, squadApiKeys, squadMembers, squadPlayers, syncJobs, mmrHistory } from "@/db/schema"
import { saveSquadApiKey } from "@/db/squad-api-keys"
import { FIXTURE_NOW } from "@/worker/seed-fixtures"
import { E2E_KEY_ENCRYPTION_SECRET } from "./auth-env"

// tests/fixtures holds the committed, anonymised recordings that the stub serves. No network.
const fixturesDirectory = "tests/fixtures/henrikdev"
const readFixture = (fileName: string) => JSON.parse(readFileSync(path.join(fixturesDirectory, fileName), "utf8"))

export const DATABASE_PATH = "data/e2e.db"
export const CONFIG_STATUS_PATH = "data/e2e-config-status.json" // the web server gets this same path via FRAGDEX_CONFIG_STATUS_PATH in playwright.config.ts (keep the two in sync)
export const ADMIN_RIOT_ID = "Player0#1000"
export const FRIEND_RIOT_ID = "Player4#1004" // recorded teammate present in every fixture Match
export const RENAMED_ADMIN_RIOT_ID = "Renamed0#1000"
export const UNKNOWN_RIOT_ID = "ghost#0000"
export const REJECTED_API_KEY = "rejected-key" // the stub answers 401 to this one

export interface RecordedRequest { path: string }

/**
 * Local stand-in for the Henrik API: account (v1), matches (v4) and MMR history (v2), answering from the recorded
 * fixtures. A Riot ID that is not in `accounts` gets a 404, like an unknown account. Records every request path.
 */
export async function startFakeHenrik() {
  const fixtureAccount = readFixture("account-v1.json")
  const fixtureMatches = readFixture("matches-v4.json")
  const fixtureMmr = readFixture("mmr-history-v2.json")
  const friendPuuid: string = fixtureMatches.data.flatMap((match: { players: { puuid: string; name: string; tag: string }[] }) => match.players).find(
    (player: { name: string; tag: string }) => `${player.name}#${player.tag}` === FRIEND_RIOT_ID,
  ).puuid
  const accountFor = (name: string, tag: string, puuid: string) => ({ status: 200, data: { ...fixtureAccount.data, puuid, name, tag } })
  const accounts = new Map<string, unknown>([
    [ADMIN_RIOT_ID.toLowerCase(), fixtureAccount],
    [RENAMED_ADMIN_RIOT_ID.toLowerCase(), accountFor("Renamed0", "1000", fixtureAccount.data.puuid)], // same PUUID, new name
    [FRIEND_RIOT_ID.toLowerCase(), accountFor("Player4", "1004", friendPuuid)],
  ])
  /** From now on the account lookup for this Riot ID resolves (to the friend's PUUID), like an account created after the first miss. */
  const makeResolvable = (riotId: string) => {
    const [name, tag] = riotId.split("#")
    accounts.set(riotId.toLowerCase(), accountFor(name, tag, friendPuuid))
  }
  const requests: RecordedRequest[] = []

  const server: Server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://stub")
    requests.push({ path: url.pathname + url.search })
    const send = (status: number, body: unknown) => { response.writeHead(status, { "content-type": "application/json" }); response.end(JSON.stringify(body)) }
    if (request.headers.authorization === REJECTED_API_KEY) return send(401, { status: 401, errors: [{ message: "Invalid API key" }] })
    const [, , version, ...rest] = url.pathname.split("/").map(decodeURIComponent)
    if (version === "v1" && rest[0] === "account") {
      const account = accounts.get(`${rest[1]}#${rest[2]}`.toLowerCase())
      return account ? send(200, account) : send(404, { status: 404, errors: [{ message: "Account not found" }] })
    }
    if (version === "v4") { // by-puuid/matches/{region}/pc/{puuid}: one page holds all fixture Matches, later pages are empty
      return send(200, { ...fixtureMatches, data: Number(url.searchParams.get("start") ?? 0) === 0 ? fixtureMatches.data : [] })
    }
    if (version === "v2") { // by-puuid/mmr-history/{region}/pc/{puuid}: only the recorded account has RR history
      const isRecordedAccount = rest.at(-1) === fixtureAccount.data.puuid
      return send(200, isRecordedAccount ? fixtureMmr : { ...fixtureMmr, data: { ...fixtureMmr.data, history: [] } })
    }
    return send(404, { status: 404 })
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve)) // ephemeral port: never clashes
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  return {
    baseUrl,
    friendPuuid,
    makeResolvable,
    requests,
    /** Requests recorded since the last call to `clear`. */
    requestsMatching: (text: string) => requests.filter((recorded) => recorded.path.toLowerCase().includes(text.toLowerCase())),
    clear: () => { requests.length = 0 },
    stop: () => new Promise<void>((resolve) => { server.close(() => resolve()); server.closeAllConnections() }),
  }
}

export type FakeHenrik = Awaited<ReturnType<typeof startFakeHenrik>>

/** The real worker (tsx worker.ts) on data/e2e.db with KEY_ENCRYPTION_SECRET (it refuses to start without it) and the Henrik URL pointed at the stub. The Squad's API Key is seeded valid in global-setup; the stub accepts any key. */
export function createWorkerHarness(henrikBaseUrl: string) {
  let child: ChildProcess | null = null
  let output = ""

  return {
    start(environmentOverrides: Record<string, string> = {}) {
      // The tsx CLI is run through node directly (no shell), so killing the child ends the whole worker.
      child = spawn(process.execPath, ["node_modules/tsx/dist/cli.mjs", "--tsconfig", "tsconfig.json", "worker.ts"], {
        env: {
          ...process.env,
          FRAGDEX_DB_PATH: DATABASE_PATH,
          FRAGDEX_CONFIG_STATUS_PATH: CONFIG_STATUS_PATH,
          HENRIKDEV_BASE_URL: henrikBaseUrl,
          KEY_ENCRYPTION_SECRET: E2E_KEY_ENCRYPTION_SECRET,
          ...environmentOverrides,
        },
        stdio: ["ignore", "pipe", "pipe"],
      })
      child.stdout?.on("data", (chunk) => { output += chunk })
      child.stderr?.on("data", (chunk) => { output += chunk })
    },
    async stop() {
      if (!child || child.exitCode !== null) return
      const exited = new Promise<void>((resolve) => child!.once("exit", () => resolve()))
      child.kill()
      await exited
      child = null
    },
    getOutput: () => output,
    dispose() {}, // nothing to clean up since the config file import was retired
  }
}

/** Puts data/e2e.db back to its seeded players state (worker stopped): only the recorded admin, aliases as global-setup made them, no jobs. */
export function resetPlayersToSeed() {
  const { sqlite, db } = openDatabase(DATABASE_PATH)
  try {
    const admin = db.select().from(players).all().find((player) => player.backfillDoneAt === FIXTURE_NOW) // the seeded admin, whoever holds the admin flag now
    if (!admin) throw new Error("e2e DB has no seeded admin")
    db.transaction((transaction) => {
      transaction.delete(syncJobs).run()
      transaction.delete(mmrHistory).where(ne(mmrHistory.puuid, admin.puuid)).run()
      transaction.delete(playerAliases).run()
      transaction.delete(players).where(ne(players.puuid, admin.puuid)).run()
      transaction.delete(squadPlayers).where(ne(squadPlayers.puuid, admin.puuid)).run()
      transaction.update(squadPlayers).set({ status: "active", removedAt: null }).run()
      transaction.update(squadMembers).set({ linkedPuuid: null }).run() // one person per player, so only the seeded Owner is linked
      transaction.update(squadMembers).set({ linkedPuuid: admin.puuid, role: "owner" }).where(eq(squadMembers.userId, "user-e2e-signed-in-session")).run()
      transaction.update(players).set({ riotId: ADMIN_RIOT_ID, status: "active", removedAt: null, isAdmin: true, backfillCursor: null, backfillDoneAt: FIXTURE_NOW }).where(eq(players.puuid, admin.puuid)).run()
      for (const riotId of [ADMIN_RIOT_ID, "oldname#1234"]) {
        transaction.insert(playerAliases).values({ riotId, puuid: admin.puuid, lastSeenAt: FIXTURE_NOW - (riotId === ADMIN_RIOT_ID ? 0 : 1) }).run()
      }
    })
    db.delete(squadApiKeys).run() // the Squad key back to valid, as global-setup seeded it
    saveSquadApiKey(db, SQUAD_ID, "e2e-stub-key", E2E_KEY_ENCRYPTION_SECRET, FIXTURE_NOW)
    db.update(squadApiKeys).set({ status: "valid", checkedAt: FIXTURE_NOW }).run()
    db.delete(syncJobs).run()
  } finally {
    sqlite.close()
  }
}

/** Runs `read` against data/e2e.db and closes it again. */
export function readDatabase<Result>(read: (db: ReturnType<typeof openDatabase>["db"]) => Result): Result {
  const { sqlite, db } = openDatabase(DATABASE_PATH)
  try {
    return read(db)
  } finally {
    sqlite.close()
  }
}

export const findPlayer = (puuid: string) => readDatabase((db) => db.select().from(players).where(eq(players.puuid, puuid)).get())
export const findJob = (kind: "backfill" | "purge", puuid: string, status: "done") =>
  readDatabase((db) => db.select().from(syncJobs).where(and(eq(syncJobs.kind, kind), eq(syncJobs.puuid, puuid), eq(syncJobs.status, status))).get())

/** Queues a player job the way the web app does (ADR 005); the running worker claims it on its next poll. */
const SQUAD_ID = 1 // the seeded, migrated Squad "squad"
const insertPlayerJob = (values: { kind: "add_player" | "remove_player"; puuid?: string; payload?: { riotId: string; region: string } }, squadId = SQUAD_ID) =>
  readDatabase((db) => db.insert(syncJobs).values({ ...values, squadId, status: "pending", createdAt: Date.now() }).run())
export const queueAddPlayer = (riotId: string) => insertPlayerJob({ kind: "add_player", payload: { riotId, region: "ap" } }) // also Undo: add_player for a removed Riot ID
export const queueRemovePlayer = (puuid: string, squadId = SQUAD_ID) => insertPlayerJob({ kind: "remove_player", puuid }, squadId)
