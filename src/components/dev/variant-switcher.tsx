"use client"

import { useCallback, useEffect } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { VARIANTS, parseVariant } from "./variants"

/** Dev-only floating switcher for comparing layout variants via `?variant=`. */
export function VariantSwitcher() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const currentIndex = VARIANTS.findIndex((variant) => variant.key === parseVariant(searchParams.get("variant")))

  const step = useCallback(
    (direction: number) => {
      const nextVariant = VARIANTS[(currentIndex + direction + VARIANTS.length) % VARIANTS.length]
      const nextParams = new URLSearchParams(searchParams.toString())
      nextParams.set("variant", nextVariant.key)
      router.replace(`${pathname}?${nextParams.toString()}`)
    },
    [currentIndex, pathname, router, searchParams],
  )

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      const target = event.target as HTMLElement | null
      if (target?.closest("input, textarea, select, [contenteditable=true], [role=combobox], [role=listbox]")) return
      step(event.key === "ArrowRight" ? 1 : -1)
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [step])

  if (process.env.NODE_ENV === "production") return null
  const arrowClassName = "inline-flex size-8 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
  return (
    <div className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full border border-border bg-popover p-1 text-popover-foreground shadow-lg">
      <button type="button" aria-label="Previous variant" className={arrowClassName} onClick={() => step(-1)}><ChevronLeft className="size-4" /></button>
      <span className="min-w-44 whitespace-nowrap px-2 text-center font-mono text-xs" aria-live="polite">{VARIANTS[currentIndex].label}</span>
      <button type="button" aria-label="Next variant" className={arrowClassName} onClick={() => step(1)}><ChevronRight className="size-4" /></button>
    </div>
  )
}
