import { and, eq } from "drizzle-orm"
import { writeConfigStatus } from "@/config/config-status"
import { regionSchema, riotIdSchema } from "@/config/tracked-players"
import { playerAliases, playerInvites, players, squadMembers, squadPlayers, squads, syncJobs } from "@/db/schema"
import type { HenrikClient } from "@/lib/henrikdev/client"
import { asKeyPool, type KeyPool } from "./key-pool"
import type { Database } from "./normalize/raw-store"
import { REMOVAL_GRACE_MS } from "./purge"
import { configStatus } from "./reconcile"
import { refreshPlayerTracking } from "./squad-tracking"
import { enqueueBackfillIfNeeded, registerPlayer } from "./sync"

// ADR 005/007: the web app inserts add_player / remove_player jobs carrying the Squad; only the worker changes players and squad_players.
// Undo (F03) is an add_player for the removed Riot ID within 24 h: it restores the Squad's row, with no API call and no new Backfill.

function setUnresolved(riotId: string, unresolved: boolean, now: () => number) {
  const others = configStatus.unresolvedRiotIds.filter((unresolvedRiotId) => unresolvedRiotId !== riotId)
  configStatus.unresolvedRiotIds = unresolved ? [...others, riotId] : others
  configStatus.checkedAt = now()
  writeConfigStatus(configStatus)
}

/** Adds the player to the Squad (restoring a removed row). A player already tracked by any Squad is reused as is: no lookup, no new Backfill. A new one is resolved with the requesting Squad's own key. Returns the Squad whose key was used, or null. */
async function addPlayer(db: Database, pool: KeyPool, squadId: number, riotId: string, region: string, now: () => number) {
  const trackedPlayer = db.select({ puuid: players.puuid }).from(playerAliases)
    .innerJoin(players, eq(players.puuid, playerAliases.puuid))
    .where(and(eq(playerAliases.riotId, riotId.toLowerCase()), eq(players.status, "active"))).get()
  // the Squad row and the players refresh share one transaction with the player writes, so a crash never leaves players active with no active Squad row
  const joinSquad = (puuid: string) => {
    // Undo is over once the grace period has passed, even if another Squad's tracking kept the player from being purged: the old link must not come back
    const squadRow = db.select().from(squadPlayers).where(and(eq(squadPlayers.squadId, squadId), eq(squadPlayers.puuid, puuid))).get()
    if (squadRow?.status === "removed" && squadRow.removedAt != null && squadRow.removedAt <= now() - REMOVAL_GRACE_MS) {
      db.update(squadMembers).set({ linkedPuuid: null }).where(and(eq(squadMembers.squadId, squadId), eq(squadMembers.linkedPuuid, puuid))).run()
    }
    db.insert(squadPlayers).values({ squadId, puuid, status: "active", removedAt: null, addedAt: now() })
      .onConflictDoUpdate({ target: [squadPlayers.squadId, squadPlayers.puuid], set: { status: "active", removedAt: null } }).run()
    refreshPlayerTracking(db, puuid)
  }
  let puuid: string | null
  let keySquadId: number | null = null
  if (trackedPlayer) {
    puuid = trackedPlayer.puuid
    db.transaction(() => joinSquad(trackedPlayer.puuid))
  } else {
    const keyed = pool.forSquad(squadId)
    if (!keyed) throw new Error("this Squad has no valid API Key")
    keySquadId = keyed.squadId
    puuid = await registerPlayer(db, keyed.client, { riotId, region, onRegistered: joinSquad }, now)
  }
  setUnresolved(riotId, puuid === null, now)
  if (puuid === null) throw new Error(`could not find ${riotId}`)
  enqueueBackfillIfNeeded(db, puuid, now) // a no-op for a player whose Backfill is done or already queued
  return keySquadId
}

/**
 * Removes the player from this Squad only; syncing stops, and the purge clock starts, only when no Squad is left tracking them.
 * Their unused personal Invite Link from this Squad is deleted for good (#240): an Undo doesn't bring it back.
 */
function removePlayer(db: Database, squadId: number, puuid: string, now: () => number) {
  const squadRow = db.select().from(squadPlayers).where(and(eq(squadPlayers.squadId, squadId), eq(squadPlayers.puuid, puuid))).get()
  if (!squadRow) throw new Error("player is not a Tracked Player of this Squad")
  db.transaction(() => {
    db.delete(playerInvites).where(and(eq(playerInvites.squadId, squadId), eq(playerInvites.puuid, puuid))).run()
    if (squadRow.status !== "removed") db.update(squadPlayers).set({ status: "removed", removedAt: now() }).where(and(eq(squadPlayers.squadId, squadId), eq(squadPlayers.puuid, puuid))).run()
    refreshPlayerTracking(db, puuid) // also on a re-run, healing a removal interrupted before the refresh
  })
}

/** Deleting a Squad: its active players are removed from it (the Removal rule: the purge clock starts only for players no other Squad tracks), then the Squad row goes, cascading its squad_players. */
function deleteSquad(db: Database, squadId: number, now: () => number) {
  db.transaction(() => {
    const activeRows = db.select({ puuid: squadPlayers.puuid }).from(squadPlayers).where(and(eq(squadPlayers.squadId, squadId), eq(squadPlayers.status, "active"))).all()
    db.update(squadPlayers).set({ status: "removed", removedAt: now() }).where(and(eq(squadPlayers.squadId, squadId), eq(squadPlayers.status, "active"))).run()
    for (const { puuid } of activeRows) refreshPlayerTracking(db, puuid)
    db.delete(squads).where(eq(squads.id, squadId)).run()
  })
}

/** Runs one claimed add_player / remove_player / delete_squad job. Ends done or failed; a failure changes nothing. */
export async function runPlayerJob(db: Database, source: HenrikClient | KeyPool, jobId: number, now: () => number = Date.now) {
  const job = db.select().from(syncJobs).where(eq(syncJobs.id, jobId)).get()!
  try {
    if (job.squadId == null) throw new Error(`${job.kind} job has no Squad`)
    let keySquadId: number | null = null
    if (job.kind === "add_player") {
      const riotId = riotIdSchema.safeParse(job.payload?.riotId)
      const region = regionSchema.safeParse(job.payload?.region)
      if (!riotId.success) throw new Error("add_player job has an invalid Riot ID (expected Name#Tag)")
      if (!region.success) throw new Error("add_player job has an invalid region")
      keySquadId = await addPlayer(db, asKeyPool(source), job.squadId, riotId.data, region.data, now)
    } else if (job.kind === "delete_squad") {
      deleteSquad(db, job.squadId, now)
    } else {
      if (!job.puuid) throw new Error(`${job.kind} job has no puuid`)
      removePlayer(db, job.squadId, job.puuid, now)
    }
    db.update(syncJobs).set({ status: "done", keySquadId, finishedAt: now() }).where(eq(syncJobs.id, jobId)).run()
  } catch (error) {
    db.update(syncJobs).set({ status: "failed", error: error instanceof Error ? error.message : String(error), finishedAt: now() }).where(eq(syncJobs.id, jobId)).run()
  }
}
