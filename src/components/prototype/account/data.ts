import { and, count, eq } from "drizzle-orm"
import { connection } from "next/server"
import { openDatabase } from "@/db/connection"
import { listAccountSquads } from "@/db/account"
import { accounts, squadMembers, squads } from "@/db/schema"
import { loadShellData, type ShellData } from "../shell/shell-data"

export type AccountSquadRow = {
  slug: string
  name: string
  role: "owner" | "member"
  linkedPuuid: string | null
  trackedPlayers: { puuid: string; riotId: string }[]
  memberCount: number
  joined: string
  isSample?: boolean
}

export type AccountData = {
  shell: ShellData
  user: ShellData["user"]
  /** Sign-in providers of the User (accounts table); empty when the local DB has none. */
  providers: string[]
  squads: AccountSquadRow[]
  ownedSquadNames: string[]
}

const formatJoined = (joinedAt: number) => new Date(joinedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })

/**
 * Real local DB data for /account: the shell's stand-in User (first Squad's Owner), their Squads via `listAccountSquads`, their sign-in providers.
 * Two labelled sample Squads (Member / Owner) fill the list when the User has fewer than three, built from the first real Squad's Tracked Players.
 * `viewAs=member` makes every role Member, which unblocks Leave and Delete account.
 */
export async function loadAccountData(viewAs: "owner" | "member"): Promise<AccountData> {
  await connection()
  const shell = await loadShellData(viewAs)
  const { sqlite, db } = openDatabase()
  try {
    const userRow = db.select({ id: squads.ownerUserId }).from(squads).where(eq(squads.slug, shell.squads[0].slug)).get()
    const userId = userRow?.id
    if (!userId) throw new Error("prototype account needs a Squad with an Owner in the local DB")
    const real: AccountSquadRow[] = listAccountSquads(db, userId).map((accountSquad) => {
      const membership = db.select({ joinedAt: squadMembers.joinedAt }).from(squadMembers).where(and(eq(squadMembers.squadId, accountSquad.squadId), eq(squadMembers.userId, userId))).get()
      const memberCount = db.select({ total: count() }).from(squadMembers).where(eq(squadMembers.squadId, accountSquad.squadId)).get()?.total ?? 1
      return { ...accountSquad, role: viewAs === "member" ? "member" : accountSquad.role, memberCount, joined: formatJoined(membership?.joinedAt ?? 0) }
    })
    const sampleTrackedPlayers = real[0]?.trackedPlayers ?? []
    const samples: AccountSquadRow[] = real.length >= 3 ? [] : [
      { slug: "weekend-five", name: "Weekend Five", role: "member", linkedPuuid: null, trackedPlayers: sampleTrackedPlayers.slice(0, 5), memberCount: 5, joined: "12 Nov 2026", isSample: true },
      { slug: "ranked-grind", name: "Ranked Grind", role: viewAs === "member" ? "member" : "owner", linkedPuuid: sampleTrackedPlayers[1]?.puuid ?? null, trackedPlayers: sampleTrackedPlayers.slice(0, 7), memberCount: 3, joined: "2 Dec 2026", isSample: true },
    ]
    const providers = db.select({ providerId: accounts.providerId }).from(accounts).where(eq(accounts.userId, userId)).all().map((account) => account.providerId)
    const allSquads = [...real, ...samples]
    return { shell, user: shell.user, providers, squads: allSquads, ownedSquadNames: allSquads.filter((squad) => squad.role === "owner").map((squad) => squad.name) }
  } finally {
    sqlite.close()
  }
}
