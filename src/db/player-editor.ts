import { and, asc, eq, gt, inArray } from "drizzle-orm"
import { syncJobs, players, squadPlayers } from "@/db/schema"
import { UNDO_WINDOW_MS, validateRegionInput, validateRiotIdInput } from "@/lib/tracked-player-input"
import { regionSchema, riotIdSchema } from "@/config/tracked-players"
import { isTrackedRow, type PlayerRowData, type PlayerRowStatus } from "@/lib/player-rows"
import type { Database } from "@/worker/normalize/raw-store"

// ADR 005/007: the app never writes `players` or `squad_players`; it inserts add_player / remove_player jobs for the Squad and the worker applies them.
// The rows below are what the worker will have once the queued jobs ran, so the editor answers at once.

/** A failed add stays visible this long (then the sync chip's unresolved list is all that is left). */
const FAILED_ADD_VISIBLE_MS = 10 * 60_000

const sameRiotId = (riotIdA: string, riotIdB: string) => riotIdA.toLowerCase() === riotIdB.toLowerCase()

/** Tracked players in add order, then lookups, removed, and errors last. */
const orderGroup = (row: PlayerRowData) => (row.status === "error" ? 3 : row.status === "removed" ? 2 : row.status === "looking-up" ? 1 : 0)

/** The Squad's rows: its own players (active, or removed within the Undo window) with the open jobs that concern them. */
export function getPlayerEditorRows(db: Database, squadId: number, nowMs: number): PlayerRowData[] {
  const storedPlayers = db.select({ puuid: players.puuid, riotId: players.riotId, region: players.region, status: squadPlayers.status, removedAt: squadPlayers.removedAt })
    .from(squadPlayers).innerJoin(players, eq(players.puuid, squadPlayers.puuid)).where(eq(squadPlayers.squadId, squadId)).orderBy(asc(squadPlayers.addedAt), asc(players.puuid)).all()
    .filter((player) => player.status === "active" || (player.removedAt ?? 0) > nowMs - UNDO_WINDOW_MS)
  const squadPuuids = storedPlayers.map((player) => player.puuid)
  const openJobs = db.select().from(syncJobs).where(and(inArray(syncJobs.status, ["pending", "running"]), inArray(syncJobs.kind, ["backfill", "add_player", "remove_player"]))).orderBy(asc(syncJobs.id)).all()
    .filter((job) => (job.kind === "backfill" ? squadPuuids.includes(job.puuid ?? "") : job.squadId === squadId))

  const rows: PlayerRowData[] = storedPlayers.map((player) => {
    const backfillJob = openJobs.find((job) => job.kind === "backfill" && job.puuid === player.puuid)
    const status: PlayerRowStatus = player.status === "removed" ? "removed" : backfillJob ? (backfillJob.status === "running" ? "backfilling" : "queued") : "active"
    return {
      id: player.puuid, puuid: player.puuid, riotId: player.riotId, region: player.region.toLowerCase(), status,
      saved: backfillJob?.progress?.matchesSaved, removedAt: player.removedAt ?? undefined,
    }
  })

  for (const job of openJobs) {
    const target = rows.find((row) => row.puuid !== null && row.puuid === job.puuid)
    if (job.kind === "remove_player" && target) Object.assign(target, { status: "removed", removedAt: job.createdAt })
    else if (job.kind === "add_player" && job.payload) {
      const existing = rows.find((row) => row.status !== "looking-up" && sameRiotId(row.riotId, job.payload!.riotId))
      if (existing?.status === "removed") Object.assign(existing, { status: "active", removedAt: undefined }) // Undo
      else if (!existing) rows.push({ id: `job-${job.id}`, puuid: null, riotId: job.payload.riotId, region: job.payload.region, status: "looking-up" })
    }
  }

  const failedAdds = db.select().from(syncJobs).where(and(eq(syncJobs.kind, "add_player"), eq(syncJobs.squadId, squadId), eq(syncJobs.status, "failed"), gt(syncJobs.finishedAt, nowMs - FAILED_ADD_VISIBLE_MS))).orderBy(asc(syncJobs.id)).all()
  for (const job of failedAdds) {
    if (!job.payload || rows.some((row) => sameRiotId(row.riotId, job.payload!.riotId))) continue // retried or added since
    const notFound = job.error?.toLowerCase().startsWith("could not find")
    const message = notFound ? `Could not find ${job.payload.riotId} in ${job.payload.region.toUpperCase()}. Nothing was changed.` : `Could not add ${job.payload.riotId}: ${job.error ?? "unknown error"}`
    rows.push({ id: `job-${job.id}`, puuid: null, riotId: job.payload.riotId, region: job.payload.region, status: "error", message })
  }

  return rows.map((row, position) => ({ row, position })).sort((a, b) => orderGroup(a.row) - orderGroup(b.row) || a.position - b.position).map(({ row }) => row)
}

export type PlayerChangeResult = { ok: true } | { ok: false; error: string }

const fail = (error: string): PlayerChangeResult => ({ ok: false, error })
const insertJob = (db: Database, values: { kind: "add_player" | "remove_player"; squadId: number; puuid?: string; payload?: { riotId: string; region: string } }, nowMs: number): PlayerChangeResult => {
  db.insert(syncJobs).values({ ...values, status: "pending", createdAt: nowMs }).run()
  return { ok: true }
}

/** Validates and queues an add_player job. Input is checked here again: the form check is a convenience, not the boundary. */
export function queueAddPlayer(db: Database, squadId: number, rawRiotId: unknown, rawRegion: unknown, nowMs: number): PlayerChangeResult {
  const riotId = validateRiotIdInput(rawRiotId)
  if (!riotId.ok) return fail(riotId.error)
  const region = validateRegionInput(rawRegion)
  if (!region.ok) return fail(region.error)
  // the worker validates with these schemas too (ADR 005): refuse here what it would fail on later
  if (!riotIdSchema.safeParse(riotId.value).success || !regionSchema.safeParse(region.value).success) return fail("That Riot ID or region is not valid.")
  const existing = getPlayerEditorRows(db, squadId, nowMs).find((row) => row.status !== "error" && sameRiotId(row.riotId, riotId.value))
  if (existing?.status === "removed") return fail(`${existing.riotId} was removed. Use Undo in the list to keep their Matches.`)
  if (existing) return fail(`${existing.riotId} is already a Tracked Player.`)
  return insertJob(db, { kind: "add_player", squadId, payload: { riotId: riotId.value, region: region.value } }, nowMs)
}

function findRow(db: Database, squadId: number, puuid: unknown, nowMs: number) {
  return typeof puuid === "string" ? getPlayerEditorRows(db, squadId, nowMs).find((row) => row.puuid === puuid) : undefined
}

export function queueRemovePlayer(db: Database, squadId: number, puuid: unknown, nowMs: number): PlayerChangeResult {
  const row = findRow(db, squadId, puuid, nowMs)
  if (!row || !isTrackedRow(row)) return fail("That player is not a Tracked Player.")
  const otherTrackedCount = getPlayerEditorRows(db, squadId, nowMs).filter((other) => other.puuid !== row.puuid && isTrackedRow(other)).length
  if (otherTrackedCount === 0) return fail(`${row.riotId} is the only Tracked Player. Add another player first.`)
  return insertJob(db, { kind: "remove_player", squadId, puuid: row.puuid! }, nowMs)
}

/** Undo: an add_player for the removed Riot ID, which the worker restores with no API call. */
export function queueUndoRemove(db: Database, squadId: number, puuid: unknown, nowMs: number): PlayerChangeResult {
  const row = findRow(db, squadId, puuid, nowMs)
  if (!row || row.status !== "removed") return fail("That player is not removed, or the 24 hour Undo window has closed.")
  const region = validateRegionInput(row.region)
  return insertJob(db, { kind: "add_player", squadId, payload: { riotId: row.riotId, region: region.ok ? region.value : "eu" } }, nowMs)
}

