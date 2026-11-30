"use client"

import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { resolveAct } from "@/lib/act-filter"

export interface ActOption {
  value: string
  label: string
}

/** Act select bound to the `act` search param; other params (mode, tab) are kept. */
export function ActSelectControl({ options }: { options: ActOption[] }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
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
      <SelectTrigger size="sm" aria-label="Act">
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
