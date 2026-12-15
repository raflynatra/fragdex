export const REGIONS = [
  { value: "ap", label: "AP · Asia Pacific" },
  { value: "eu", label: "EU · Europe" },
  { value: "na", label: "NA · North America" },
  { value: "kr", label: "KR · Korea" },
  { value: "latam", label: "LATAM · Latin America" },
  { value: "br", label: "BR · Brazil" },
]

/** How long a removed Tracked Player can be restored with Undo (ADR 005). */
export const UNDO_WINDOW_MS = 24 * 60 * 60_000

const RIOT_ID_PATTERN = /^.{3,16}#[A-Za-z0-9]{3,5}$/

export type InputResult<Value> = { ok: true; value: Value } | { ok: false; error: string }

/** Trims and validates a typed Riot ID. Same rules in the form and at the server boundary. */
export function validateRiotIdInput(rawRiotId: unknown): InputResult<string> {
  const riotId = typeof rawRiotId === "string" ? rawRiotId.trim() : ""
  if (!riotId) return { ok: false, error: "Enter a Riot ID, like Name#1234." }
  if (!RIOT_ID_PATTERN.test(riotId) || riotId.split("#").length !== 2) {
    return { ok: false, error: "Use the format Name#Tag: a 3 to 16 character name, then #, then a 3 to 5 character tag." }
  }
  return { ok: true, value: riotId }
}

export function validateRegionInput(rawRegion: unknown): InputResult<string> {
  const region = typeof rawRegion === "string" ? rawRegion.toLowerCase() : ""
  return REGIONS.some((regionOption) => regionOption.value === region) ? { ok: true, value: region } : { ok: false, error: "Choose a region." }
}

/** "23h 59m left" until the Undo window closes; never below 0. */
export function formatUndoTimeLeft(removedAtMs: number, nowMs: number) {
  const minutesLeft = Math.max(0, Math.ceil((removedAtMs + UNDO_WINDOW_MS - nowMs) / 60_000))
  return `${Math.floor(minutesLeft / 60)}h ${minutesLeft % 60}m left`
}
