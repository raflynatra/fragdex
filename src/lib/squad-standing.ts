export interface SquadStanding {
  /** 1-based; tied players share a position (Q1: ties share), the next distinct value skips ahead (1, 1, 3). */
  position: number
  rankedCount: number
  /** Position 1, ties included. */
  isBest: boolean
}

/** Standing of `puuid` among `candidates` (ranked players only; null values do not compete). Higher is better. Null when `puuid` has no value. */
export function squadStanding(puuid: string, candidates: { puuid: string; value: number | null }[]): SquadStanding | null {
  const competing = candidates.filter((candidate): candidate is { puuid: string; value: number } => candidate.value !== null)
  const own = competing.find((candidate) => candidate.puuid === puuid)
  if (!own) return null
  const position = competing.filter((candidate) => candidate.value > own.value).length + 1
  return { position, rankedCount: competing.length, isBest: position === 1 }
}
