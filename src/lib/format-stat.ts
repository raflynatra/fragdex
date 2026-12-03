const EM_DASH = "—"

/** ACS as a whole number; null as an em dash. */
export function formatAcs(acs: number | null): string {
  return acs === null ? EM_DASH : String(Math.round(acs))
}

/** K/D to 2 decimals; null as an em dash. */
export function formatKd(kd: number | null): string {
  return kd === null ? EM_DASH : kd.toFixed(2)
}

const EN_DASH = "–"

/** Zero division shows an en dash (owner decision); otherwise `digits` decimals. */
export function formatStat(value: number | null, digits = 0): string {
  return value === null ? EN_DASH : value.toFixed(digits)
}

/** Percent with 1 decimal; zero division as an en dash. */
export function formatPercent(value: number | null): string {
  return value === null ? EN_DASH : `${value.toFixed(1)}%`
}

/** Performance Score as a whole number; "—" when no Match has one (older games). */
export function formatPerformanceScore(value: number | null): string {
  return value === null ? EM_DASH : String(Math.round(value))
}
