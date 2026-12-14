export type PlayerRowStatus = "active" | "looking-up" | "queued" | "backfilling" | "removed" | "error"

export type PlayerRowData = {
  /** puuid for known players, `job-<id>` for lookups and failures. */
  id: string
  puuid: string | null
  riotId: string
  region: string
  isAdmin: boolean
  status: PlayerRowStatus
  /** Backfilling: matches saved so far (the worker gives no total). */
  saved?: number
  removedAt?: number
  message?: string
}

export const isTrackedRow = (row: PlayerRowData) => row.status === "active" || row.status === "queued" || row.status === "backfilling"

/** Riot IDs of rows that were backfilling in `previous` and are active now. */
export const newlyBackfilledRiotIds = (previous: PlayerRowData[], current: PlayerRowData[]) =>
  current
    .filter((row) => row.status === "active" && previous.some((previousRow) => previousRow.id === row.id && previousRow.status === "backfilling"))
    .map((row) => row.riotId)
