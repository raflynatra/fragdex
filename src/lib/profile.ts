export const PROFILE_TABS = ["overview", "matches", "agents", "maps", "weapons", "teammates"] as const
export type ProfileTab = (typeof PROFILE_TABS)[number]

export const isProfileTab = (segment: string): segment is ProfileTab => (PROFILE_TABS as readonly string[]).includes(segment)

/** `/p/[riotId]` segment `name-tag` to `name#tag` (the last `-` splits the tag; names may contain `-`). Null when malformed. */
export function parseRiotIdSegment(segment: string): string | null {
  let decoded: string
  try { decoded = decodeURIComponent(segment) } catch { return null }
  const splitAt = decoded.lastIndexOf("-")
  if (splitAt < 1 || splitAt === decoded.length - 1) return null
  return `${decoded.slice(0, splitAt)}#${decoded.slice(splitAt + 1)}`
}
