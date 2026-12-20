"use client"

import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { resolveAct, resolveMode } from "@/lib/act-filter"

export interface ActOption {
  value: string
  label: string
}

/** Act select for the current Mode, bound to the `act` search param; other params (mode, tab) are kept. */
export function ActSelectControl({ optionsByMode }: { optionsByMode: Record<string, ActOption[]> }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const mode = resolveMode(searchParams.get("mode"), Object.keys(optionsByMode)) // same resolver as Home
  const options = optionsByMode[mode] ?? []
  const actSeasonIds = options.filter((option) => option.value !== "all").map((option) => option.value)
  const currentAct = resolveAct(searchParams.get("act"), actSeasonIds) ?? "all"

  function changeAct(nextAct: string | null) {
    if (!nextAct) return
    const nextParams = new URLSearchParams(searchParams.toString())
    nextParams.set("act", nextAct)
    router.push(`${pathname}?${nextParams.toString()}`)
  }

  return (
    <Select value={currentAct} onValueChange={changeAct} items={options}>
      <SelectTrigger size="sm" aria-label="Act" className="max-md:data-[size=sm]:h-11">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
