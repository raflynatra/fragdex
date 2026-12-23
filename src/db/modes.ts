import { and, eq } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { matches } from "./schema"

export const DEFAULT_MODE = "competitive"

export interface ModeOption {
  value: string
  label: string
}

/**
 * Names of the Modes the Mode selector offers, by queue id. A Mode without a name here is hidden (#251): its Matches stay stored,
 * and adding its name brings them back.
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

/** Named Modes with at least one non-Excluded Match; Competitive is always listed first. 8-team Modes never reach `matches`. */
export function getPlayedModes(db: ReturnType<typeof openDatabase>["db"]): ModeOption[] {
  const playedQueueIds = db
    .selectDistinct({ queueId: matches.queueId })
    .from(matches)
    .where(and(eq(matches.isCustom, false), eq(matches.isRemake, false)))
    .all()
    .map((row) => row.queueId)
  const otherQueueIds = playedQueueIds.filter((queueId) => queueId !== DEFAULT_MODE && Object.hasOwn(MODE_LABELS, queueId)).sort()
  return [DEFAULT_MODE, ...otherQueueIds].map((queueId) => ({ value: queueId, label: MODE_LABELS[queueId] }))
}
