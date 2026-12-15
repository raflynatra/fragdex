import { readFileSync } from "node:fs"
import { z } from "zod"

// Format: docs/api/api-contracts.md section 3.1.
export const regionSchema = z.enum(["ap", "eu", "na", "kr", "latam", "br"])
export const riotIdSchema = z.string().refine((riotId) => riotId.split("#").length === 2 && riotId.split("#").every(Boolean), "riotId must contain exactly one #")

export const trackedPlayersConfigSchema = z
  .object({
    admin: riotIdSchema,
    players: z.array(z.object({ riotId: riotIdSchema, region: regionSchema })).min(1),
  })
  .superRefine((config, context) => {
    const lowerCasedRiotIds = config.players.map((player) => player.riotId.toLowerCase())
    if (new Set(lowerCasedRiotIds).size !== lowerCasedRiotIds.length) context.addIssue({ code: "custom", message: "duplicate riotId" })
    if (!lowerCasedRiotIds.includes(config.admin.toLowerCase())) context.addIssue({ code: "custom", message: "admin must be one of the listed riotIds" })
  })

export type TrackedPlayersConfig = z.infer<typeof trackedPlayersConfigSchema>

export function configPath() {
  return process.env.FRAGDEX_CONFIG_PATH ?? "tracked-players.json"
}

/** Reads and validates the config file; throws a readable error naming the file for a missing, malformed or invalid file. */
export function loadTrackedPlayersConfig(filePath: string = configPath()): TrackedPlayersConfig {
  const hint = "This file is only used for the one-time import on an empty database (path via FRAGDEX_CONFIG_PATH); manage players from Manage players in the admin menu."
  let rawConfig: unknown
  try {
    rawConfig = JSON.parse(readFileSync(filePath, "utf8"))
  } catch (error) {
    throw new Error(`Tracked players config "${filePath}" is missing or not valid JSON (${error instanceof Error ? error.message : error}). ${hint}`)
  }
  const parsedConfig = trackedPlayersConfigSchema.safeParse(rawConfig)
  if (!parsedConfig.success) throw new Error(`Tracked players config "${filePath}" is invalid: ${parsedConfig.error.message}. ${hint}`)
  return parsedConfig.data
}
