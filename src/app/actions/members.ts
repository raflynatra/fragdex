"use server"

import { revalidatePath } from "next/cache"
import { setLinkedPlayer, type AccountResult } from "@/db/account"
import { openDatabase } from "@/db/connection"
import { createPlayerInvite, regenerateInviteToken, removeMember, revokePlayerInvite, transferOwnership } from "@/db/invites"
import { requireSquadAccessForAction } from "@/lib/squad-access"

// Owner-only, re-checked on every call (ADR-006). A Member or a non-member gets a thrown error, never a result.
async function asOwner<Result>(squadSlug: string, run: (db: ReturnType<typeof openDatabase>["db"], owner: { squadId: number; userId: string }) => Result): Promise<Result> {
  const { squadId, user } = await requireSquadAccessForAction(squadSlug, { role: "owner" })
  const { sqlite, db } = openDatabase()
  try {
    const result = run(db, { squadId, userId: user.id })
    revalidatePath(`/s/${squadSlug}/settings`)
    return result
  } finally {
    sqlite.close()
  }
}

/** Set (or, with null, clear) the Linked Player of one person of the Squad. */
export async function setMemberLinkedPlayer(squadSlug: string, userId: string, puuid: string | null): Promise<AccountResult> {
  return asOwner(squadSlug, (db, { squadId }) => {
    const result = setLinkedPlayer(db, squadId, userId, puuid)
    revalidatePath("/", "layout") // Home, the header and Account all read the link
    return result
  })
}

/** Replaces the Invite Link token; the old link stops working. */
export async function regenerateInviteLink(squadSlug: string): Promise<{ ok: true }> {
  return asOwner(squadSlug, (db, { squadId }) => (regenerateInviteToken(db, squadId), { ok: true as const }))
}

/** Creates the player's personal one-time Invite Link, replacing an unused one. */
export async function createPlayerInviteLink(squadSlug: string, puuid: string): Promise<AccountResult> {
  return asOwner(squadSlug, (db, { squadId }) => createPlayerInvite(db, squadId, puuid))
}

export async function revokePlayerInviteLink(squadSlug: string, puuid: string): Promise<AccountResult> {
  return asOwner(squadSlug, (db, { squadId }) => revokePlayerInvite(db, squadId, puuid))
}

export async function removeSquadMember(squadSlug: string, userId: string): Promise<{ ok: boolean }> {
  return asOwner(squadSlug, (db, { squadId }) => ({ ok: removeMember(db, squadId, userId) }))
}

export async function transferSquadOwnership(squadSlug: string, newOwnerUserId: string): Promise<{ ok: boolean }> {
  return asOwner(squadSlug, (db, { squadId, userId }) => ({ ok: transferOwnership(db, squadId, userId, newOwnerUserId) }))
}
