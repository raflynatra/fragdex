const FALLBACK_COLOUR = "#8a8f98"

/** valorant-api competitivetiers colour is RRGGBBAA hex; CSS gets the opaque #RRGGBB. Grey when the cache has none. */
export function rankColour(tierColour: string | null | undefined): string {
  return tierColour && /^[0-9a-f]{6}/i.test(tierColour) ? `#${tierColour.slice(0, 6)}` : FALLBACK_COLOUR
}
