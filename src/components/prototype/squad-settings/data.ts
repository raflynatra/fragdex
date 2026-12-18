import { asc } from "drizzle-orm"
import { getMainAgentIds } from "@/content/cache"
import { resolveAgentIcons } from "@/components/squad/holder-icon"
import { openDatabase } from "@/db/connection"
import { listMembers } from "@/db/invites"
import { getPlayerEditorRows } from "@/db/player-editor"
import { squads } from "@/db/schema"
import { getSquadApiKeyView } from "@/db/squad-api-keys"
import { formatUndoTimeLeft } from "@/lib/tracked-player-input"

export type SettingsPlayer = {
  id: string
  riotId: string
  region: string
  status: "active" | "looking-up" | "queued" | "backfilling" | "removed" | "error"
  saved?: number
  undoLeft?: string
  message?: string
  iconUrl: string | null
  isSample?: boolean
}
export type SettingsMember = { userId: string; name: string; avatar: string | null; role: "owner" | "member"; joinedLabel: string; isSample?: boolean }
export type ApiKeyView = { last4: string; status: "checking" | "valid" | "invalid"; lastError: string | null }
export type SettingsData = {
  squadName: string
  squadSlug: string
  apiKey: ApiKeyView | null
  players: SettingsPlayer[]
  members: SettingsMember[]
  inviteUrl: string
}

const joinedFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" })
const keyOverrides: Record<string, ApiKeyView | null> = {
  none: null,
  valid: { last4: "4f2a", status: "valid", lastError: null },
  checking: { last4: "4f2a", status: "checking", lastError: null },
  invalid: { last4: "4f2a", status: "invalid", lastError: "HenrikDev rejected the key (401)" },
}

/**
 * Real local DB data, read-only: the production queries for the first Squad. Nothing is written (the real invite token query creates one, so the link here is a sample).
 * Sample rows (marked) fill states the local DB rarely has: a Backfill, a failed add, a removed player with Undo, extra Members.
 * `?key=none|valid|checking|invalid` previews the API Key states.
 */
export function loadSettingsData(keyOverride: string | undefined): SettingsData {
  const nowMs = Date.now()
  const { sqlite, db } = openDatabase()
  try {
    const squad = db.select().from(squads).orderBy(asc(squads.id)).get()
    if (!squad) throw new Error("prototype needs a Squad in the local DB (FRAGDEX_DB_PATH)")
    const mainAgents = getMainAgentIds(db)
    const rows = getPlayerEditorRows(db, squad.id, nowMs)
    const agentIcons = resolveAgentIcons(db, mainAgents.values())
    const realPlayers: SettingsPlayer[] = rows.map((row) => ({
      id: row.id, riotId: row.riotId, region: row.region, status: row.status, saved: row.saved, message: row.message,
      undoLeft: row.removedAt ? formatUndoTimeLeft(row.removedAt, nowMs) : undefined,
      iconUrl: row.puuid ? (agentIcons[mainAgents.get(row.puuid) ?? ""]?.iconUrl ?? null) : null,
    }))
    const region = realPlayers[0]?.region ?? "eu"
    const samplePlayers: SettingsPlayer[] = [
      { id: "sample-backfill", riotId: "NewRecruit#4821", region, status: "backfilling", saved: 37, iconUrl: null, isSample: true },
      { id: "sample-removed", riotId: "Departed#0001", region, status: "removed", undoLeft: "21h 14m left", iconUrl: null, isSample: true },
      { id: "sample-error", riotId: "Typo#9999", region, status: "error", message: `Could not find Typo#9999 in ${region.toUpperCase()}. Nothing was changed.`, iconUrl: null, isSample: true },
    ]
    const realMembers: SettingsMember[] = listMembers(db, squad.id).map((member) => ({ ...member, joinedLabel: joinedFormat.format(member.joinedAt) }))
    const sampleMembers: SettingsMember[] = realMembers.length > 1 ? [] : [
      { userId: "sample-1", name: "Mika", avatar: null, role: "member", joinedLabel: "Nov 30, 2026", isSample: true },
      { userId: "sample-2", name: "Dani Okafor", avatar: null, role: "member", joinedLabel: "Dec 4, 2026", isSample: true },
    ]
    const realKey = getSquadApiKeyView(db, squad.id)
    return {
      squadName: squad.name,
      squadSlug: squad.slug,
      apiKey: keyOverride && keyOverride in keyOverrides ? keyOverrides[keyOverride] : realKey,
      players: [...realPlayers, ...samplePlayers],
      members: [...realMembers, ...sampleMembers],
      inviteUrl: "https://fragdex.example/invite/q7Xc2mRk9TfLw3Zb",
    }
  } finally {
    sqlite.close()
  }
}
