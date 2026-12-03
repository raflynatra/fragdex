import { and, eq } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { matches } from "./schema"

export const DEFAULT_MODE = "competitive"

export interface ModeOption {
  value: string
  label: string
}

/**
 * Nicer names for queue ids. Only competitive/unrated are verified (fixture `queue.name`); the rest were not verified
 * against live Henrik data. The Match table stores no `queue.name`, so unknown ids fall back to the raw queue_id.
 */
export const MODE_LABELS: Record<string, string> = {
  competitive: "Competitive",
  unrated: "Unrated",
  spikerush: "Spike Rush",
  deathmatch: "Deathmatch",
  swiftplay: "Swiftplay",
  premier: "Premier",
  hurm: "Team Deathmatch",
  snowball: "Snowball Fight",
  onefa: "Replication",
  ggteam: "Escalation",
}

/** Modes with at least one non-Excluded Match; Competitive is always listed first. 8-team Modes never reach `matches`. */
export function getPlayedModes(db: ReturnType<typeof openDatabase>["db"]): ModeOption[] {
  const playedQueueIds = db
    .selectDistinct({ queueId: matches.queueId })
    .from(matches)
    .where(and(eq(matches.isCustom, false), eq(matches.isRemake, false)))
    .all()
    .map((row) => row.queueId)
  const otherQueueIds = playedQueueIds.filter((queueId) => queueId !== DEFAULT_MODE).sort()
  return [DEFAULT_MODE, ...otherQueueIds].map((queueId) => ({ value: queueId, label: MODE_LABELS[queueId] ?? queueId }))
}
