import { z } from "zod"
import type { content } from "@/db/schema"

// valorant-api.com is keyless and has no Henrik-style limit, so it does not go through the throttled Henrik
// client (bound to the Henrik host and key). Only the fields in api-contracts.md §2 are read.

const BASE_URL = "https://valorant-api.com"
export type ContentRow = Omit<typeof content.$inferInsert, "gameVersion">
type FetchImpl = typeof fetch

const optionalText = z.string().nullish()
const listOf = <Item extends z.ZodType>(item: Item) => z.object({ data: z.array(item) })

const agentsSchema = listOf(z.object({
  uuid: z.string(), displayName: z.string(), displayIcon: optionalText, fullPortrait: optionalText,
  bustPortrait: optionalText, role: z.object({ displayName: z.string() }).nullish(),
}))
const mapsSchema = listOf(z.object({
  uuid: z.string(), displayName: z.string(), listViewIcon: optionalText, splash: optionalText,
}))
const tiersSchema = listOf(z.object({
  tiers: z.array(z.object({ tier: z.number(), tierName: z.string(), color: optionalText, smallIcon: optionalText, largeIcon: optionalText })),
}))
const weaponsSchema = listOf(z.object({
  uuid: z.string(), displayName: z.string(), displayIcon: optionalText, killStreamIcon: optionalText, category: optionalText,
}))
const seasonsSchema = listOf(z.object({
  uuid: z.string(), displayName: z.string(), type: optionalText, startTime: optionalText, endTime: optionalText, parentUuid: optionalText,
}))

async function getJson<Schema extends z.ZodType>(fetchImpl: FetchImpl, path: string, schema: Schema): Promise<z.infer<Schema>> {
  const response = await fetchImpl(`${BASE_URL}${path}`)
  if (!response.ok) throw new Error(`valorant-api ${path} responded ${response.status}`)
  const parsed = schema.safeParse(await response.json())
  if (!parsed.success) throw new Error(`valorant-api ${path} shape changed at ${parsed.error.issues[0].path.join(".")}`)
  return parsed.data
}

/** Fetches the five endpoints and maps them to `content` rows. Throws if any fails, so a refresh is all-or-nothing. */
export async function fetchContentRows(fetchImpl: FetchImpl = fetch): Promise<ContentRow[]> {
  const [agents, maps, tierSets, weapons, seasons] = await Promise.all([
    getJson(fetchImpl, "/v1/agents?isPlayableCharacter=true", agentsSchema),
    getJson(fetchImpl, "/v1/maps", mapsSchema),
    getJson(fetchImpl, "/v1/competitivetiers", tiersSchema),
    getJson(fetchImpl, "/v1/weapons", weaponsSchema),
    getJson(fetchImpl, "/v1/seasons", seasonsSchema),
  ])
  const latestTierSet = tierSets.data.at(-1)?.tiers ?? []
  return [
    ...agents.data.map((agent): ContentRow => ({
      kind: "agent", id: agent.uuid, name: agent.displayName, iconUrl: agent.displayIcon ?? null,
      imageUrl: agent.fullPortrait ?? null, extra: { role: agent.role?.displayName ?? null, bustPortrait: agent.bustPortrait ?? null },
    })),
    ...maps.data.map((map): ContentRow => ({
      kind: "map", id: map.uuid, name: map.displayName, iconUrl: map.listViewIcon ?? null, imageUrl: map.splash ?? null,
    })),
    ...latestTierSet.map((tier): ContentRow => ({
      kind: "tier", id: String(tier.tier), name: tier.tierName, iconUrl: tier.smallIcon ?? null, imageUrl: tier.largeIcon ?? null,
      extra: { color: tier.color ?? null },
    })),
    ...weapons.data.map((weapon): ContentRow => ({
      kind: "weapon", id: weapon.uuid, name: weapon.displayName, iconUrl: weapon.displayIcon ?? null,
      imageUrl: weapon.killStreamIcon ?? null, extra: { category: weapon.category ?? null },
    })),
    ...seasons.data.map((season): ContentRow => ({
      kind: "season", id: season.uuid, name: season.displayName,
      extra: { type: season.type ?? null, parentUuid: season.parentUuid ?? null, startTime: season.startTime ?? null, endTime: season.endTime ?? null },
    })),
  ]
}
