import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import path from "node:path"

/** Cross-process channel: the worker writes its config check result here, the Next.js server reads it (S16). */
export type ConfigStatus = { error: string | null; unresolvedRiotIds: string[]; checkedAt: number | null }

export function configStatusPath() {
  return process.env.FRAGDEX_CONFIG_STATUS_PATH ?? "data/config-status.json"
}

/** Writer for the worker: atomic replace so the reader never sees a half-written file. */
export function writeConfigStatus(status: ConfigStatus, filePath: string = configStatusPath()) {
  mkdirSync(path.dirname(filePath), { recursive: true })
  const tempPath = `${filePath}.tmp`
  try {
    writeFileSync(tempPath, JSON.stringify(status))
    renameSync(tempPath, filePath)
  } catch (error) {
    // Windows can refuse the rename while the reader has the file open; the worker's next reconcile rewrites it.
    console.error("[config-status] could not write status file:", error instanceof Error ? error.message : error)
  }
}

/** Reads the worker's config status; a missing/unreadable file or malformed fields mean "no problem". */
export function readConfigStatus(filePath: string = configStatusPath()): Pick<ConfigStatus, "error" | "unresolvedRiotIds"> {
  try {
    const status = JSON.parse(readFileSync(/*turbopackIgnore: true*/ filePath, "utf8")) as Partial<ConfigStatus>
    return {
      error: typeof status.error === "string" && status.error ? status.error : null,
      unresolvedRiotIds: Array.isArray(status.unresolvedRiotIds) ? status.unresolvedRiotIds.filter((riotId) => typeof riotId === "string") : [],
    }
  } catch {
    return { error: null, unresolvedRiotIds: [] }
  }
}

/** Returns the worker's config error message, or null when there is none. */
export function readConfigError(filePath: string = configStatusPath()): string | null {
  return readConfigStatus(filePath).error
}
