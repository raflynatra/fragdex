import { connection } from "next/server"
import { asc, eq } from "drizzle-orm"
import { openDatabase } from "@/db/connection"
import { listMembers } from "@/db/invites"
import { getSquadTrackedPuuids, getUser } from "@/db/squads"
import { players, squads } from "@/db/schema"
import { loadShellData, type ShellData } from "@/components/prototype/shell/shell-data"

export type PublicPageKey = "welcome" | "landing" | "sign-in" | "invite"
export type PublicState = string

export type InviteSquad = { name: string; ownerName: string; memberCount: number; trackedCount: number; riotIds: string[] }

export type PublicData = { shell: ShellData; invite: InviteSquad }

/** Real local DB data: the first Squad stands in for the Squad behind the Invite Link; the shell data supplies the signed-in User and "Your Squads". */
export async function loadPublicData(): Promise<PublicData> {
  await connection()
  const shell = await loadShellData("owner")
  const { sqlite, db } = openDatabase()
  try {
    const squadRow = db.select().from(squads).orderBy(asc(squads.id)).get()
    if (!squadRow) throw new Error("prototype needs a Squad in the local DB")
    const owner = squadRow.ownerUserId ? getUser(db, squadRow.ownerUserId) : null
    const trackedPuuids = getSquadTrackedPuuids(db, squadRow.id)
    const riotIds = [...trackedPuuids].slice(0, 6).map((puuid) => db.select().from(players).where(eq(players.puuid, puuid)).get()?.riotId).filter((riotId): riotId is string => !!riotId)
    return {
      shell,
      invite: { name: squadRow.name, ownerName: owner?.name ?? "the Owner", memberCount: listMembers(db, squadRow.id).length, trackedCount: trackedPuuids.length, riotIds },
    }
  } finally {
    sqlite.close()
  }
}
