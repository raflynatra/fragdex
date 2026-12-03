export interface ProgressMatch {
  matchId: string
  /** Absolute rating (tier * 100 + RR) after the Match; null without mmr_history. */
  elo: number | null
  rrChange: number | null
}

export interface ProgressPoint {
  matchId: string
  /** Match number, 1-based, oldest first. */
  index: number
  /** Exact rating where tracked, else the tier floor carried over (dashed). */
  elo: number
  tracked: boolean
  /** Chart series values: set where that series is drawn; boundary points carry both so the lines join. */
  exact: number | null
  estimated: number | null
}

/**
 * Progress through the Act from oldest-first Matches. Untracked Matches (Q6, before tracking began) sit on a
 * tier step: the tier floor of the first tracked rating-before. Later gaps carry the previous value.
 * Empty when no Match has tracked RR: there is nothing exact to anchor to.
 */
export function deriveActProgress(allMatches: ProgressMatch[]): ProgressPoint[] {
  const matches = allMatches.filter((match) => match.elo !== 0) // placement rows (elo 0, tier 0) are not chart points
  const first = matches.find((match) => match.elo !== null)
  if (!first) return []
  const eloBefore = first.elo! - (first.rrChange ?? 0)
  let previous = Math.floor(eloBefore / 100) * 100
  const base = matches.map((match, position) => {
    const tracked = match.elo !== null
    if (tracked) previous = match.elo!
    return { matchId: match.matchId, index: position + 1, elo: previous, tracked }
  })
  return base.map((point, position) => {
    const isDashed = !point.tracked || base[position - 1]?.tracked === false || base[position + 1]?.tracked === false
    return { ...point, exact: point.tracked ? point.elo : null, estimated: isDashed ? point.elo : null }
  })
}

/** Screen-reader summary of the chart. */
export function describeActProgress(points: ProgressPoint[]): string {
  const hasDashed = points.some((point) => point.estimated !== null && !point.tracked)
  return `Act progress over ${points.length} Matches: rating ${points[0].elo} at the start, ${points[points.length - 1].elo} now.${hasDashed ? " Dashed line means tier only, no RR data." : ""}`
}

/** Henrik `elo` counts from Iron 1 (tier id 3), 100 per tier: tier id = floor(elo / 100) + 3. */
export const tierIdOfElo = (elo: number) => Math.floor(elo / 100) + 3
