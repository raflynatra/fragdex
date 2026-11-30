const EM_DASH = "—"

/** ACS as a whole number; null as an em dash. */
export function formatAcs(acs: number | null): string {
  return acs === null ? EM_DASH : String(Math.round(acs))
}

/** K/D to 2 decimals; null as an em dash. */
export function formatKd(kd: number | null): string {
  return kd === null ? EM_DASH : kd.toFixed(2)
}
