"use server"

import { revalidatePath } from "next/cache"
import { openDatabase } from "@/db/connection"
import { changeSquadSlug as updateSquadSlug, MAX_SQUAD_NAME_LENGTH, queueDeleteSquad } from "@/db/squads"
import { squads } from "@/db/schema"
import { eq } from "drizzle-orm"
import { requireSquadAccessForAction } from "@/lib/squad-access"

export type SquadProfileResult = { ok: true } | { ok: false; error: string }

// Owner-only, re-checked on every call (ADR-006): a Member or a non-member gets a thrown error, never a result.
export async function renameSquad(squadSlug: string, name: string): Promise<SquadProfileResult> {
  const { squadId } = await requireSquadAccessForAction(squadSlug, { role: "owner" })
  const trimmedName = name.trim()
  if (!trimmedName || trimmedName.length > MAX_SQUAD_NAME_LENGTH) return { ok: false, error: `Give the Squad a name of up to ${MAX_SQUAD_NAME_LENGTH} characters` }
  const { sqlite, db } = openDatabase()
  try {
    db.update(squads).set({ name: trimmedName }).where(eq(squads.id, squadId)).run()
  } finally {
    sqlite.close()
  }
  revalidatePath(`/s/${squadSlug}`, "layout")
  revalidatePath("/")
  return { ok: true }
}

/** On success the client navigates to `/s/<slug>/settings`; the old slug stops resolving. */
export async function changeSquadSlug(squadSlug: string, newSlug: string): Promise<{ ok: true; slug: string } | { ok: false; error: string }> {
  const { squadId } = await requireSquadAccessForAction(squadSlug, { role: "owner" })
  const { sqlite, db } = openDatabase()
  try {
    const result = updateSquadSlug(db, squadId, newSlug)
    if (result.ok) {
      revalidatePath(`/s/${squadSlug}`, "layout")
      revalidatePath("/")
    }
    return result
  } finally {
    sqlite.close()
  }
}

/** Removes access at once; the worker then applies the Removal rule to the Squad's players (24 h purge only for players no other Squad tracks). */
export async function deleteSquad(squadSlug: string, confirmName: string): Promise<SquadProfileResult> {
  const { squadId, name } = await requireSquadAccessForAction(squadSlug, { role: "owner" })
  if (confirmName !== name) return { ok: false, error: "Type the Squad's name exactly to delete it" }
  const { sqlite, db } = openDatabase()
  try {
    queueDeleteSquad(db, squadId)
  } finally {
    sqlite.close()
  }
  revalidatePath("/")
  revalidatePath(`/s/${squadSlug}`, "layout")
  return { ok: true }
}
