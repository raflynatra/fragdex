/** The `?v=` pick, falling back to the first variant key; used by pages and by the switcher. */
export function pickVariant(rawVariant: string | string[] | undefined, variantKeys: string[]): string {
  const requestedVariant = Array.isArray(rawVariant) ? rawVariant[0] : rawVariant
  return requestedVariant && variantKeys.includes(requestedVariant) ? requestedVariant : variantKeys[0]
}
