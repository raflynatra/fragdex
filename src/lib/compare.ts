import { squadHref } from "./act-filter"
import { formatPercent, formatStat } from "./format-stat"

export const MAX_COMPARE_PLAYERS = 5
export const MIN_COMPARE_PLAYERS = 2

/** `players` search param to its non-empty `name-tag` segments (comma-separated, order kept). */
export function parsePlayersParam(rawPlayers: string | string[] | null | undefined): string[] {
  const players = Array.isArray(rawPlayers) ? rawPlayers[0] : rawPlayers
  return (players ?? "").split(",").map((segment) => segment.trim()).filter(Boolean)
}

/** Drop duplicates (first wins), then keep the first 5. */
export function limitPlayers<T>(items: T[]): T[] {
  return [...new Set(items)].slice(0, MAX_COMPARE_PLAYERS)
}

/** The Squad's compare URL for `riotIds` (`name#tag`), carrying the `mode`/`act` params. */
export function compareHref(squadSlug: string, riotIds: string[], carriedParams: URLSearchParams): string {
  const segments = riotIds.map((riotId) => encodeURIComponent(riotId.replace("#", "-"))).join(",")
  const query = [segments && `players=${segments}`, ...["mode", "act"].flatMap((name) => carriedParams.has(name) ? [`${name}=${encodeURIComponent(carriedParams.get(name)!)}`] : [])].filter(Boolean).join("&")
  return `${squadHref(squadSlug)}/compare${query ? `?${query}` : ""}`
}

/** One player's stat duel values; all null when the player has no Match in the filter. */
export interface DuelValues {
  matches: number | null
  winPercent: number | null
  acs: number | null
  performanceScore: number | null
  kd: number | null
  adr: number | null
  hsPercent: number | null
  kast: number | null
  firstBloods: number | null
  firstDeaths: number | null
  clutchesWon: number | null
}

export const duelRows: { key: keyof DuelValues; label: string; lowerIsBetter?: boolean; format: (value: number | null) => string }[] = [
  { key: "matches", label: "Matches", format: (value) => formatStat(value) },
  { key: "winPercent", label: "Win%", format: formatPercent },
  { key: "acs", label: "ACS", format: (value) => formatStat(value) },
  { key: "performanceScore", label: "Performance Score", format: (value) => formatStat(value) },
  { key: "kd", label: "K/D", format: (value) => formatStat(value, 2) },
  { key: "adr", label: "ADR", format: (value) => formatStat(value) },
  { key: "hsPercent", label: "HS%", format: formatPercent },
  { key: "kast", label: "KAST", format: formatPercent },
  { key: "firstBloods", label: "First Bloods", format: (value) => formatStat(value) },
  { key: "firstDeaths", label: "First Deaths", lowerIsBetter: true, format: (value) => formatStat(value) },
  { key: "clutchesWon", label: "Clutches won", format: (value) => formatStat(value) },
]

/** Indexes holding the best value (all of them on a tie); null never wins. */
export function bestIndexes(values: (number | null)[], lowerIsBetter = false): number[] {
  const present = values.filter((value) => value !== null)
  if (!present.length) return []
  const best = lowerIsBetter ? Math.min(...present) : Math.max(...present)
  return values.flatMap((value, index) => (value === best ? [index] : []))
}

/** The stat rows in the grouped table, in order. */
export const statGroups: { label: string; hint: string; keys: (keyof DuelValues)[] }[] = [
  { label: "Record", hint: "Volume and results", keys: ["matches", "winPercent"] },
  { label: "Output", hint: "Damage and kills per round or Match", keys: ["acs", "performanceScore", "kd", "adr"] },
  { label: "Aim and survival", hint: "Accuracy and staying alive", keys: ["hsPercent", "kast"] },
  { label: "Round impact", hint: "Opening duels and clutches", keys: ["firstBloods", "firstDeaths", "clutchesWon"] },
]

/**
 * Indexes leading a stat. Only players with at least `minMatches` Matches compete (a small sample can't lead), and with fewer than two
 * contenders nobody leads. Partial ties lead together, but when every contender has the same value nobody does; null never wins.
 */
export function leadIndexes(values: (number | null)[], matchCounts: number[], minMatches: number, lowerIsBetter = false): number[] {
  const contenders = values.flatMap((value, index) => (matchCounts[index] >= minMatches && value !== null ? [index] : []))
  if (contenders.length < 2) return []
  // Everyone eligible on the same value: nothing to lead (owner decision, F11).
  if (contenders.every((index) => values[index] === values[contenders[0]])) return []
  const leaders = bestIndexes(contenders.map((index) => values[index]), lowerIsBetter)
  return leaders.map((leaderPosition) => contenders[leaderPosition])
}
