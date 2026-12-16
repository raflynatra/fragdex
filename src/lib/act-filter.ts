export const ALL_TIME = "all"

/** Search params carried across in-app links so Mode/Act follow the viewer. */
const CARRIED_PARAMS = ["mode", "act"] as const

/**
 * Resolve the `act` search param against the Acts that have a counted Match (newest first).
 * Unknown or missing values fall back to the newest Act; `all` is All-time; null when no Act exists yet.
 */
export function resolveAct(rawAct: string | string[] | null | undefined, actSeasonIds: string[]): string | null {
  const requestedAct = Array.isArray(rawAct) ? rawAct[0] : rawAct
  if (requestedAct === ALL_TIME) return ALL_TIME
  if (requestedAct && actSeasonIds.includes(requestedAct)) return requestedAct
  return actSeasonIds[0] ?? null
}

/** Append the carried params (`mode`, `act`) present in `searchParams` to `href`. */
export function carryParams(href: string, searchParams: URLSearchParams): string {
  const carried = new URLSearchParams()
  for (const paramName of CARRIED_PARAMS) {
    const paramValue = searchParams.get(paramName)
    if (paramValue !== null) carried.set(paramName, paramValue)
  }
  const query = carried.toString()
  return query ? `${href}${href.includes("?") ? "&" : "?"}${query}` : href
}

/** A Squad's base path, `/s/[squadSlug]`; Squad page links append their own path to it. */
export function squadHref(squadSlug: string): string {
  return `/s/${encodeURIComponent(squadSlug)}`
}

/** `name#tag` to the Squad's `/s/[squadSlug]/p/[riotId]` segment `name-tag`. */
export function profileHref(squadSlug: string, riotId: string): string {
  return `${squadHref(squadSlug)}/p/${encodeURIComponent(riotId.replace("#", "-"))}`
}

/** The Squad's page for one Match (`matchId` raw, it is encoded here). */
export function matchHref(squadSlug: string, matchId: string): string {
  return `${squadHref(squadSlug)}/m/${encodeURIComponent(matchId)}`
}

/** Resolve the `mode` search param against the played Modes; unknown or missing falls back to Competitive. */
export function resolveMode(rawMode: string | string[] | null | undefined, modeIds: string[]): string {
  const requestedMode = Array.isArray(rawMode) ? rawMode[0] : rawMode
  return requestedMode && modeIds.includes(requestedMode) ? requestedMode : "competitive"
}
