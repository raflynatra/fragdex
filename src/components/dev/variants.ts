export const VARIANTS = [
  { key: "A", label: "A (Side form)" },
  { key: "B", label: "B (Top bar)" },
  { key: "C", label: "C (Dense table + dialog)" },
]

export function parseVariant(raw: string | string[] | null | undefined) {
  return VARIANTS.find((variant) => variant.key === raw)?.key ?? "A"
}
