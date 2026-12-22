import { cache } from "react"
import { getMainAgentIds } from "@/content/cache"
import { openDatabase } from "@/db/connection"
import { getDirectory } from "@/db/directory"
import { getLinkedPlayer, getSquadTrackedPuuids } from "@/db/squads"
import { currentTimeMs } from "@/lib/directory"

// Home's reads that more than one Suspense child needs: one per render pass. The arguments stay primitives: `cache` compares them by identity.

/** Shared by the title, the Highlights and the roster. */
export const getSquadDirectory = cache((squadId: number, queueId: string, seasonId: string | null, newestSeasonId: string | null) => {
  const { sqlite, db } = openDatabase()
  const entries = getDirectory(db, getSquadTrackedPuuids(db, squadId), currentTimeMs(), queueId, seasonId, newestSeasonId)
  sqlite.close()
  return entries
})

/** Shared by the title's banner and the roster. */
export const getViewerLinkedPuuid = cache((squadId: number, userId: string) => {
  const { sqlite, db } = openDatabase()
  const linkedPuuid = getLinkedPlayer(db, squadId, userId)
  sqlite.close()
  return linkedPuuid
})

/** Shared by the Highlights and the roster. */
export const getSquadMainAgentIds = cache((squadId: number, queueId: string, seasonId: string | null) => {
  const { sqlite, db } = openDatabase()
  const mainAgentIds = getMainAgentIds(db, seasonId, queueId, getSquadTrackedPuuids(db, squadId))
  sqlite.close()
  return mainAgentIds
})
