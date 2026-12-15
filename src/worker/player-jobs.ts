import { and, eq } from "drizzle-orm"
import { writeConfigStatus } from "@/config/config-status"
import { regionSchema, riotIdSchema } from "@/config/tracked-players"
import { players, syncJobs } from "@/db/schema"
import type { HenrikClient } from "@/lib/henrikdev/client"
import type { Database } from "./normalize/raw-store"
import { markRemoved } from "./purge"
import { configStatus } from "./reconcile"
import { registerPlayer } from "./sync"

// ADR 005: the web app inserts add_player / remove_player / set_admin jobs; only the worker changes players.
// Undo (F03) is an add_player for the removed Riot ID within 24 h: registerPlayer restores it with no API call.

const activePlayers = (db: Database) => db.select().from(players).where(eq(players.status, "active")).all()

function setUnresolved(riotId: string, unresolved: boolean, now: () => number) {
  const others = configStatus.unresolvedRiotIds.filter((unresolvedRiotId) => unresolvedRiotId !== riotId)
  configStatus.unresolvedRiotIds = unresolved ? [...others, riotId] : others
  configStatus.checkedAt = now()
  writeConfigStatus(configStatus)
}

// Always exactly one admin: the first Tracked Player becomes it. Also run on a re-add, so an interrupted first add heals.
function ensureAdmin(db: Database, puuid: string) {
  if (!activePlayers(db).some((player) => player.isAdmin)) db.update(players).set({ isAdmin: true }).where(eq(players.puuid, puuid)).run()
}

async function addPlayer(db: Database, henrik: HenrikClient, riotId: string, region: string, now: () => number) {
  const activePlayer = activePlayers(db).find((player) => player.riotId.toLowerCase() === riotId.toLowerCase())
  if (activePlayer) return ensureAdmin(db, activePlayer.puuid)
  const puuid = await registerPlayer(db, henrik, { riotId, region }, now)
  setUnresolved(riotId, puuid === null, now)
  if (puuid === null) throw new Error(`could not find ${riotId}`)
  ensureAdmin(db, puuid)
}

function removePlayer(db: Database, puuid: string, now: () => number) {
  const player = db.select().from(players).where(eq(players.puuid, puuid)).get()
  if (!player) throw new Error("player is not an active Tracked Player")
  if (player.status === "removed") return // an interrupted removal re-run: already done
  if (player.isAdmin && activePlayers(db).length > 1) throw new Error("the admin cannot be removed; make another player admin first")
  if (player.isAdmin) db.update(players).set({ isAdmin: false }).where(eq(players.puuid, puuid)).run() // the last player: no admin left
  markRemoved(db, [puuid], now)
}

function setAdmin(db: Database, puuid: string) {
  db.transaction((transaction) => {
    const player = transaction.select().from(players).where(and(eq(players.puuid, puuid), eq(players.status, "active"))).get()
    if (!player) throw new Error("player is not an active Tracked Player")
    transaction.update(players).set({ isAdmin: false }).run()
    transaction.update(players).set({ isAdmin: true }).where(eq(players.puuid, puuid)).run()
  })
}

/** Runs one claimed add_player / remove_player / set_admin job. Ends done or failed; a failure changes nothing. */
export async function runPlayerJob(db: Database, henrik: HenrikClient, jobId: number, now: () => number = Date.now) {
  const job = db.select().from(syncJobs).where(eq(syncJobs.id, jobId)).get()!
  try {
    if (job.kind === "add_player") {
      const riotId = riotIdSchema.safeParse(job.payload?.riotId)
      const region = regionSchema.safeParse(job.payload?.region)
      if (!riotId.success) throw new Error("add_player job has an invalid Riot ID (expected Name#Tag)")
      if (!region.success) throw new Error("add_player job has an invalid region")
      await addPlayer(db, henrik, riotId.data, region.data, now)
    } else {
      if (!job.puuid) throw new Error(`${job.kind} job has no puuid`)
      if (job.kind === "remove_player") removePlayer(db, job.puuid, now)
      else setAdmin(db, job.puuid)
    }
    db.update(syncJobs).set({ status: "done", finishedAt: now() }).where(eq(syncJobs.id, jobId)).run()
  } catch (error) {
    db.update(syncJobs).set({ status: "failed", error: error instanceof Error ? error.message : String(error), finishedAt: now() }).where(eq(syncJobs.id, jobId)).run()
  }
}
