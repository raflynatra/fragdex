"use client"

import { useCallback, useEffect } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { pickVariant } from "./variant"

export type VariantOption = { key: string; label: string }

/** Fixed top bar; the pick lives in `?v=` (other params are kept), so a screenshot URL reproduces it. Bar buttons and the left/right arrow keys flip it. */
export function VariantSwitcher({ variants }: { variants: VariantOption[] }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const variantKeys = variants.map((variant) => variant.key)
  const currentKey = pickVariant(searchParams.get("v") ?? undefined, variantKeys)

  const select = useCallback(
    (nextKey: string) => {
      const nextParams = new URLSearchParams(searchParams.toString())
      nextParams.set("v", nextKey)
      router.replace(`${pathname}?${nextParams.toString()}`, { scroll: false })
    },
    [pathname, router, searchParams],
  )

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return
      const target = event.target as HTMLElement
      if (target.closest("input, textarea, select, [contenteditable], [role=combobox], [role=listbox], [role=menu], [role=slider]")) return
      const step = event.key === "ArrowRight" ? 1 : -1
      select(variantKeys[(variantKeys.indexOf(currentKey) + step + variantKeys.length) % variantKeys.length])
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  })

  return (
    <div role="toolbar" aria-label="Prototype variants" className="fixed inset-x-0 top-0 z-[100] flex h-7 items-center justify-center gap-1 bg-yellow-400 px-2 text-xs font-medium text-black">
      <span className="hidden sm:inline">Variant (← →)</span>
      {variants.map((variant) => (
        <button
          key={variant.key}
          type="button"
          aria-pressed={variant.key === currentKey}
          onClick={() => select(variant.key)}
          className="max-w-[9rem] cursor-pointer truncate rounded px-2 py-0.5 hover:bg-black/10 aria-pressed:bg-black aria-pressed:text-yellow-300 sm:max-w-none"
        >
          {variant.key.toUpperCase()}<span className="hidden sm:inline"> · {variant.label}</span>
        </button>
      ))}
    </div>
  )
}
