"use server"

import { revalidatePath } from "next/cache"
import { openDatabase } from "@/db/connection"
import { deleteAccount as removeAccount, leaveSquad as removeMembership, setLinkedPlayer as updateLinkedPlayer, type AccountResult } from "@/db/account"
import { requireSquadAccessForAction } from "@/lib/squad-access"
import { requireUserForAction } from "@/lib/session"

// Every action acts on the caller only: the user id always comes from the session, never from an argument.
async function asMember(squadSlug: string, run: (db: ReturnType<typeof openDatabase>["db"], squadId: number, userId: string) => AccountResult): Promise<AccountResult> {
  const { squadId, user } = await requireSquadAccessForAction(squadSlug) // throws for signed out and non-members
  const { sqlite, db } = openDatabase()
  try {
    const result = run(db, squadId, user.id)
    if (result.ok) revalidatePath("/", "layout") // Home, the Squad switcher and the Account page all read the membership
    return result
  } finally {
    sqlite.close()
  }
}

/** Set (or, with null, clear) the caller's Linked Player in this Squad. */
export async function setLinkedPlayer(squadSlug: string, puuid: string | null): Promise<AccountResult> {
  return asMember(squadSlug, (db, squadId, userId) => updateLinkedPlayer(db, squadId, userId, puuid))
}

/** The caller leaves the Squad; the Owner is blocked. */
export async function leaveSquad(squadSlug: string): Promise<AccountResult> {
  return asMember(squadSlug, (db, squadId, userId) => removeMembership(db, squadId, userId))
}

/** Deletes the caller's account and every session; blocked while they own a Squad. On ok the page must send the browser to sign-in. */
export async function deleteAccount(): Promise<AccountResult> {
  const user = await requireUserForAction()
  const { sqlite, db } = openDatabase()
  try {
    return removeAccount(db, user.id)
  } finally {
    sqlite.close()
  }
}
