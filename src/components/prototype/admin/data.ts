import { and, count, desc, eq, gt, isNotNull } from "drizzle-orm"
import { connection } from "next/server"
import { openDatabase } from "@/db/connection"
import { squadApiKeys, squadMembers, squadPlayers, squads, syncJobs, users } from "@/db/schema"
import { listUsersWithSquads } from "@/db/squads"
import { formatAgo, kindLabel } from "@/lib/sync-chip"
import { loadShellData, type ShellData } from "../shell/shell-data"

export type AdminUserRow = {
  id: string
  name: string
  email: string
  canCreateSquads: boolean
  isOperator: boolean
  squads: { name: string; slug: string; role: "owner" | "member" }[]
  joined: string
  isSample?: boolean
}
export type KeyStatus = "valid" | "checking" | "invalid" | "none"
export type AdminSquadRow = { slug: string; name: string; owner: string; members: number; trackedPlayers: number; keyStatus: KeyStatus; keyLast4: string | null; keyError: string | null; created: string; isSample?: boolean }
export type AdminJobRow = { id: number; kind: string; status: "pending" | "running" | "done" | "failed"; squad: string; ago: string; error: string | null }
export type AdminData = {
  shell: ShellData
  users: AdminUserRow[]
  squads: AdminSquadRow[]
  health: { lastSynced: string; pending: number; running: number; failed24h: number; done24h: number }
  jobs: AdminJobRow[]
}

const formatDate = (timestampMs: number) => new Date(timestampMs).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Real local DB data for /admin, read-only: Users with their Squads (`listUsersWithSquads`), every Squad with its API Key status, and the global sync_jobs queue.
 * The local DB has one Operator and one Squad, so labelled sample Users and Squads fill the lists. Sample rows never show real data.
 */
export async function loadAdminData(): Promise<AdminData> {
  await connection()
  const shell = await loadShellData("owner")
  const { sqlite, db } = openDatabase()
  try {
    const now = Date.now()
    const createdAtByUser = new Map(db.select({ id: users.id, createdAt: users.createdAt }).from(users).all().map((user) => [user.id, user.createdAt.getTime()]))
    const realUsers: AdminUserRow[] = listUsersWithSquads(db).map((adminUser) => ({
      ...adminUser,
      isOperator: adminUser.email.toLowerCase() === shell.user.email.toLowerCase(),
      joined: formatDate(createdAtByUser.get(adminUser.id) ?? 0),
    }))
    const sampleUsers: AdminUserRow[] = [
      { id: "s1", name: "Mika Torres", email: "mika.torres@example.com", canCreateSquads: true, isOperator: false, squads: [{ name: "Weekend Five", slug: "weekend-five", role: "owner" }], joined: "12 Nov 2026", isSample: true },
      { id: "s2", name: "Jonas Lindqvist", email: "jonas.l@example.com", canCreateSquads: false, isOperator: false, squads: [{ name: "Weekend Five", slug: "weekend-five", role: "member" }, { name: "Ranked Grind", slug: "ranked-grind", role: "member" }], joined: "14 Nov 2026", isSample: true },
      { id: "s3", name: "Aiko Tanaka", email: "aiko.tanaka@example.com", canCreateSquads: true, isOperator: false, squads: [{ name: "Ranked Grind", slug: "ranked-grind", role: "owner" }], joined: "2 Dec 2026", isSample: true },
      { id: "s4", name: "Dev Patel", email: "dev.patel@example.com", canCreateSquads: false, isOperator: false, squads: [], joined: "16 Dec 2026", isSample: true },
    ]
    const realSquads: AdminSquadRow[] = db.select().from(squads).orderBy(squads.id).all().map((squad) => {
      const owner = squad.ownerUserId ? db.select({ name: users.name }).from(users).where(eq(users.id, squad.ownerUserId)).get()?.name : null
      const memberCount = db.select({ total: count() }).from(squadMembers).where(eq(squadMembers.squadId, squad.id)).get()?.total ?? 0
      const trackedPlayers = db.select({ total: count() }).from(squadPlayers).where(and(eq(squadPlayers.squadId, squad.id), eq(squadPlayers.status, "active"))).get()?.total ?? 0
      const key = db.select().from(squadApiKeys).where(eq(squadApiKeys.squadId, squad.id)).get()
      return { slug: squad.slug, name: squad.name, owner: owner ?? "Unclaimed", members: memberCount, trackedPlayers, keyStatus: key?.status ?? "none", keyLast4: key?.last4 ?? null, keyError: key?.lastError ?? null, created: formatDate(squad.createdAt) }
    })
    const sampleSquads: AdminSquadRow[] = [
      { slug: "weekend-five", name: "Weekend Five", owner: "Mika Torres", members: 5, trackedPlayers: 5, keyStatus: "valid", keyLast4: "a41f", keyError: null, created: "12 Nov 2026", isSample: true },
      { slug: "ranked-grind", name: "Ranked Grind", owner: "Aiko Tanaka", members: 3, trackedPlayers: 7, keyStatus: "invalid", keyLast4: "9c20", keyError: "HenrikDev rejected the key (401)", created: "2 Dec 2026", isSample: true },
    ]
    const squadNameById = new Map(db.select({ id: squads.id, name: squads.name }).from(squads).all().map((squad) => [squad.id, squad.name]))
    const since = now - DAY_MS
    const countJobs = (status: AdminJobRow["status"], onlyRecent: boolean) =>
      db.select({ total: count() }).from(syncJobs).where(onlyRecent ? and(eq(syncJobs.status, status), gt(syncJobs.createdAt, since)) : eq(syncJobs.status, status)).get()?.total ?? 0
    const lastSync = db.select({ finishedAt: syncJobs.finishedAt }).from(syncJobs).where(and(eq(syncJobs.kind, "sync"), eq(syncJobs.status, "done"), isNotNull(syncJobs.finishedAt))).orderBy(desc(syncJobs.finishedAt)).get()
    const jobs: AdminJobRow[] = db.select().from(syncJobs).orderBy(desc(syncJobs.id)).limit(8).all().map((job) => ({
      id: job.id, kind: kindLabel(job.kind), status: job.status, squad: job.squadId == null ? "All Squads" : squadNameById.get(job.squadId) ?? "Deleted Squad",
      ago: formatAgo(job.finishedAt ?? job.createdAt, now), error: job.error,
    }))
    return {
      shell,
      users: [...realUsers, ...sampleUsers],
      squads: [...realSquads, ...sampleSquads],
      health: { lastSynced: lastSync?.finishedAt ? formatAgo(lastSync.finishedAt, now) : "never", pending: countJobs("pending", false), running: countJobs("running", false), failed24h: countJobs("failed", true), done24h: countJobs("done", true) },
      jobs,
    }
  } finally {
    sqlite.close()
  }
}
