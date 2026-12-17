import { notFound } from "next/navigation"
import { openDatabase } from "@/db/connection"
import { getSquadAccess, type SquadAccess } from "@/db/squads"
import { requireUser, requireUserForAction } from "./session"

type AccessOptions = { role?: "owner" } // "owner" also rejects Members

/** Squad access for the signed-in User, or null. */
function readAccess(userId: string, slug: string, options: AccessOptions): SquadAccess | null {
  const { sqlite, db } = openDatabase()
  try {
    const access = getSquadAccess(db, userId, slug)
    return access && (options.role !== "owner" || access.role === "owner") ? access : null
  } finally {
    sqlite.close()
  }
}

/** For Squad pages and layouts: signed in (else sign-in redirect) and a Member (or Owner, with `role: "owner"`), else not-found. Request-time: call it behind Suspense. */
export async function requireSquadAccess(slug: string, options: AccessOptions = {}) {
  const user = await requireUser()
  const access = readAccess(user.id, slug, options)
  if (!access) notFound()
  return { user, ...access }
}

/** For server actions: signed in and a Member (or Owner), else it throws. */
export async function requireSquadAccessForAction(slug: string, options: AccessOptions = {}) {
  const user = await requireUserForAction()
  const access = readAccess(user.id, slug, options)
  if (!access) throw new Error("Squad not found")
  return { user, ...access }
}
