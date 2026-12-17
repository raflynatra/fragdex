"use server"

import { revalidatePath } from "next/cache"
import { openDatabase } from "@/db/connection"
import { removeSquadApiKey, saveSquadApiKey } from "@/db/squad-api-keys"
import { readKeyEncryptionSecret } from "@/lib/api-key-crypto"
import { requireSquadAccessForAction } from "@/lib/squad-access"

// Owner-only, re-checked on every call (ADR-006): a Member or a non-member gets a thrown error. The key is never returned, logged or echoed in an error.
const MAX_API_KEY_LENGTH = 200

export type ApiKeyActionResult = { ok: true } | { ok: false; error: string }

/** Saves or replaces the Squad's HenrikDev key: stored encrypted as "checking" and verified by the worker (the status then reads checking, valid or invalid). */
export async function saveApiKey(squadSlug: string, apiKey: string): Promise<ApiKeyActionResult> {
  const { squadId } = await requireSquadAccessForAction(squadSlug, { role: "owner" })
  const trimmedKey = typeof apiKey === "string" ? apiKey.trim() : ""
  if (!trimmedKey) return { ok: false, error: "Enter your API Key." }
  if (trimmedKey.length > MAX_API_KEY_LENGTH || /\s/.test(trimmedKey)) return { ok: false, error: "That doesn't look like an API Key." }
  const secret = readKeyEncryptionSecret()
  const { sqlite, db } = openDatabase()
  try {
    saveSquadApiKey(db, squadId, trimmedKey, secret)
  } finally {
    sqlite.close()
  }
  revalidatePath(`/s/${squadSlug}/settings`)
  return { ok: true }
}

/** Deletes the Squad's key. Its players stop syncing unless another Squad's valid key covers them. */
export async function removeApiKey(squadSlug: string): Promise<ApiKeyActionResult> {
  const { squadId } = await requireSquadAccessForAction(squadSlug, { role: "owner" })
  const { sqlite, db } = openDatabase()
  try {
    removeSquadApiKey(db, squadId)
  } finally {
    sqlite.close()
  }
  revalidatePath(`/s/${squadSlug}/settings`)
  return { ok: true }
}
