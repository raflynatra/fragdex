export type MatchResult = "W" | "L" | "D"

export const RANK_PLACEMENT_MATCHES = 10

/** Win% = W / (W + L); draws are left out. Null when no decided Match. */
export function winPercent(wins: number, losses: number): number | null {
  return wins + losses === 0 ? null : (wins / (wins + losses)) * 100
}

export function formatWinPercent(percent: number | null): string {
  return percent === null ? "—" : `${Math.round(percent)}%`
}

/** Under 10 Matches in the filter: the card is greyed and shows "n/10 to rank". */
export function isUnderRankThreshold(matchCount: number): boolean {
  return matchCount < RANK_PLACEMENT_MATCHES
}

/** Midnight (local time of the server process, so the `TZ` env var applies) of the day containing `nowMs`. */
export function startOfLocalDay(nowMs: number): number {
  const day = new Date(nowMs)
  day.setHours(0, 0, 0, 0)
  return day.getTime()
}

export function isToday(timestampMs: number, nowMs: number): boolean {
  return startOfLocalDay(timestampMs) === startOfLocalDay(nowMs)
}

export function resultOf(won: boolean, roundsWon: number, roundsLost: number): MatchResult {
  return roundsWon === roundsLost ? "D" : won ? "W" : "L"
}

export function formatRrChange(rrChange: number): string {
  return `${rrChange > 0 ? "+" : ""}${rrChange} RR`
}

/** Why Home has nothing to list: no Tracked Player, or players but no Match in the filter. */
export function homeEmptyKind(entries: { matchCount: number }[]): "no-players" | "no-matches" | null {
  if (entries.length === 0) return "no-players"
  return entries.every((entry) => entry.matchCount === 0) ? "no-matches" : null
}

/** Request-time clock; a function so server components do not call Date.now() inline (react-hooks/purity). */
export function currentTimeMs(): number {
  return Date.now()
}
