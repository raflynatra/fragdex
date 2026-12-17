"use server"

import { openDatabase } from "@/db/connection"
import { canCreateSquads, MAX_SQUAD_NAME_LENGTH, createSquad as insertSquad, getUser, isOperator, setCanCreateSquads as updateCanCreateSquads } from "@/db/squads"
import { readAuthEnv } from "@/lib/auth-env"
import { requireUserForAction } from "@/lib/session"

export type CreateSquadResult = { ok: true; slug: string } | { ok: false; error: string }

/** Creator only (the Operator or a granted User); the caller becomes the Owner. Throws for everyone else (ADR-006: every action re-checks). */
export async function createSquad(name: string): Promise<CreateSquadResult> {
  const sessionUser = await requireUserForAction()
  const trimmedName = name.trim()
  if (!trimmedName || trimmedName.length > MAX_SQUAD_NAME_LENGTH) return { ok: false, error: `Give the Squad a name of up to ${MAX_SQUAD_NAME_LENGTH} characters` }
  const { sqlite, db } = openDatabase()
  try {
    const user = getUser(db, sessionUser.id) // fresh row: a revoked grant takes effect at once
    if (!user || !canCreateSquads(user, readAuthEnv().OPERATOR_EMAIL)) throw new Error("Not allowed to create Squads")
    return { ok: true, slug: insertSquad(db, user.id, trimmedName) }
  } finally {
    sqlite.close()
  }
}

/** Operator only: grant or revoke a User's right to create Squads. The Operator's own right is fixed. */
export async function setCanCreateSquads(userId: string, allowed: boolean): Promise<void> {
  const sessionUser = await requireUserForAction()
  const operatorEmail = readAuthEnv().OPERATOR_EMAIL
  const { sqlite, db } = openDatabase()
  try {
    const caller = getUser(db, sessionUser.id)
    if (!caller || !isOperator(caller, operatorEmail)) throw new Error("Operator only")
    if (!updateCanCreateSquads(db, userId, allowed)) throw new Error("User not found")
  } finally {
    sqlite.close()
  }
}
