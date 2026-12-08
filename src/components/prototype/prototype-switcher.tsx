"use client"

// Three variants of the Tracked Player editor on Home `/`, switchable via ?variant=, stubbed state, throwaway.
import { useEffect } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"

export const VARIANTS = [
  { key: "A", label: "A (Inline)" },
  { key: "B", label: "B (Drawer)" },
  { key: "C", label: "C (Table)" },
]

export function PrototypeSwitcher() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const current = VARIANTS.findIndex((variant) => variant.key === searchParams.get("variant"))

  const go = (step: number) => {
    const next = VARIANTS[(Math.max(current, 0) + step + VARIANTS.length) % VARIANTS.length]
    const params = new URLSearchParams(searchParams.toString())
    params.set("variant", next.key)
    router.replace(`${pathname}?${params.toString()}`)
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (target.closest("input, textarea, select, [contenteditable]")) return
      if (event.key === "ArrowLeft") go(-1)
      if (event.key === "ArrowRight") go(1)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  if (process.env.NODE_ENV === "production" || current < 0) return null
  const reset = (detail: string) => window.dispatchEvent(new CustomEvent("proto-editor-reset", { detail }))
  const buttonClass = "rounded-full px-2 py-1 text-xs hover:bg-muted"
  return (
    <div className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full border border-border bg-card/95 px-2 py-1 font-mono text-sm shadow-lg backdrop-blur">
      <button type="button" aria-label="Previous variant" className={buttonClass} onClick={() => go(-1)}>&larr;</button>
      <span className="min-w-28 text-center">{VARIANTS[current].label}</span>
      <button type="button" aria-label="Next variant" className={buttonClass} onClick={() => go(1)}>&rarr;</button>
      <span className="mx-1 h-4 w-px bg-border" />
      <button type="button" className={buttonClass} onClick={() => reset("seed")}>Reset</button>
      <button type="button" className={buttonClass} onClick={() => reset("empty")}>Empty</button>
    </div>
  )
}
