export type AttentionKeyStatus = "checking" | "valid" | "invalid"
export type AttentionSquad = { id: number; name: string; keyStatus: AttentionKeyStatus | null }
/** A job that failed in the last 24 h: the Squad it was queued for and the Squad whose key it used (either may be null). */
export type AttentionFailedJob = { squadId: number | null; keySquadId: number | null }

export type NeedsAttention = {
  /** Why each flagged Squad is flagged, by Squad id. Unflagged Squads are absent. */
  reasonsBySquadId: Map<number, string[]>
  /** Failed jobs no Squad owns (a scheduled sync of everyone, say): they flag only the Sync health tab. */
  unattributedFailureCount: number
  isSquadsTabFlagged: boolean
  isHealthTabFlagged: boolean
}

/** The Needs-attention rule: an invalid or missing key, or a failed job in the last 24 h attributed to the Squad (by job or key). "checking" never flags. */
export function findNeedsAttention(squads: AttentionSquad[], failedJobs: AttentionFailedJob[]): NeedsAttention {
  const reasonsBySquadId = new Map<number, string[]>()
  const addReason = (squadId: number, reason: string) => reasonsBySquadId.set(squadId, [...(reasonsBySquadId.get(squadId) ?? []), reason])
  for (const squad of squads) {
    if (squad.keyStatus === null) addReason(squad.id, "No API Key")
    else if (squad.keyStatus === "invalid") addReason(squad.id, "API Key invalid")
  }
  const knownSquadIds = new Set(squads.map((squad) => squad.id))
  const failuresBySquadId = new Map<number, number>()
  let unattributedFailureCount = 0
  for (const failedJob of failedJobs) {
    const attributedSquadIds = new Set([failedJob.squadId, failedJob.keySquadId].filter((squadId): squadId is number => squadId !== null && knownSquadIds.has(squadId)))
    if (attributedSquadIds.size === 0) unattributedFailureCount++
    for (const squadId of attributedSquadIds) failuresBySquadId.set(squadId, (failuresBySquadId.get(squadId) ?? 0) + 1)
  }
  for (const [squadId, failureCount] of failuresBySquadId) addReason(squadId, failureCount === 1 ? "1 job failed in the last 24 h" : `${failureCount} jobs failed in the last 24 h`)
  return {
    reasonsBySquadId,
    unattributedFailureCount,
    isSquadsTabFlagged: reasonsBySquadId.size > 0,
    isHealthTabFlagged: failedJobs.length > 0,
  }
}
