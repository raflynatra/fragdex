/** Outcome of the last add_player lookups; the sync chip (S16) reads the unresolved Riot IDs through the status file. Process-local: the worker owns it. */
export const configStatus: { error: string | null; unresolvedRiotIds: string[]; checkedAt: number | null } = { error: null, unresolvedRiotIds: [], checkedAt: null }
