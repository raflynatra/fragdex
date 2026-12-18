import { connection } from "next/server"
import { getActLabel } from "@/content/cache"
import { openDatabase } from "@/db/connection"
import { getDirectory, type DirectoryEntry } from "@/db/directory"
import { getActSeasonIds } from "@/db/match-filter"
import { getPlayedModes } from "@/db/modes"
import { getLinkedPlayer, getSquadTrackedPuuids, getUser, listUserSquads } from "@/db/squads"
import { readSyncStatusSafely } from "@/db/sync-status"
import { players, squads } from "@/db/schema"
import { eq, asc } from "drizzle-orm"
import { profileHref } from "@/lib/act-filter"
import { chipText } from "@/lib/sync-chip"

export type ShellSquad = { slug: string; name: string; role: "owner" | "member"; isSample?: boolean }

export type ShellData = {
  squad: ShellSquad
  squads: ShellSquad[]
  user: { name: string; email: string; avatar: string | null }
  isOperator: boolean
  isCreator: boolean
  linkedRiotId: string | null
  players: { riotId: string; href: string }[]
  entries: DirectoryEntry[]
  modes: { value: string; label: string }[]
  actsByMode: Record<string, { value: string; label: string }[]>
  sync: { label: string; isActive: boolean }
}

/**
 * Real local DB data for the shell: the first Squad's Owner stands in as the signed-in User (no session needed in dev).
 * `viewAs=member` previews the Member menu. With one real Squad, two labelled sample Squads fill the switcher.
 */
export async function loadShellData(viewAs: "owner" | "member"): Promise<ShellData> {
  await connection()
  const { sqlite, db } = openDatabase()
  try {
    const firstSquad = db.select().from(squads).orderBy(asc(squads.id)).get()
    if (!firstSquad?.ownerUserId) throw new Error("prototype shell needs a Squad with an Owner in the local DB (FRAGDEX_DB_PATH)")
    const userRow = getUser(db, firstSquad.ownerUserId)
    if (!userRow) throw new Error("Squad owner row is missing")
    const realSquads: ShellSquad[] = listUserSquads(db, userRow.id).map((access) => ({ slug: access.slug, name: access.name, role: viewAs === "member" ? "member" : access.role }))
    const squad = realSquads[0]
    const linkedPuuid = getLinkedPlayer(db, firstSquad.id, userRow.id)
    const linkedRiotId = linkedPuuid ? (db.select().from(players).where(eq(players.puuid, linkedPuuid)).get()?.riotId ?? null) : null
    const trackedPuuids = getSquadTrackedPuuids(db, firstSquad.id)
    const modes = getPlayedModes(db)
    const entries = getDirectory(db, trackedPuuids, Date.now(), "competitive", "all", null)
    const status = readSyncStatusSafely(firstSquad.id)
    const operatorEmail = process.env.OPERATOR_EMAIL?.toLowerCase()
    return {
      squad,
      squads: realSquads.length > 1 ? realSquads : [...realSquads, { slug: "weekend-five", name: "Weekend Five", role: "member", isSample: true }, { slug: "ranked-grind", name: "Ranked Grind", role: "owner", isSample: true }],
      user: { name: userRow.name, email: userRow.email, avatar: userRow.avatar ?? null },
      isOperator: operatorEmail === userRow.email.toLowerCase(),
      isCreator: true, // ponytail: always shown so the Creator entry can be judged; the real menu hides it for non-Creators
      linkedRiotId,
      players: entries.map((entry) => ({ riotId: entry.riotId, href: profileHref(squad.slug, entry.riotId) })),
      entries,
      modes,
      actsByMode: Object.fromEntries(modes.map((mode) => [mode.value, [...getActSeasonIds(db, mode.value).map((seasonId) => ({ value: seasonId, label: getActLabel(db, seasonId) ?? seasonId })), { value: "all", label: "All-time" }]])),
      sync: { label: chipText(status?.activeJob ?? null, status?.lastSyncedAt ?? null, Date.now()), isActive: status?.activeJob != null },
    }
  } finally {
    sqlite.close()
  }
}
