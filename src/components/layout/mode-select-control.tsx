"use client"

import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { resolveMode } from "@/lib/act-filter"

export interface ModeOption {
  value: string
  label: string
}

/** Mode select bound to the `mode` search param; other params (act, tab) are kept. */
export function ModeSelectControl({ options }: { options: ModeOption[] }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const currentMode = resolveMode(searchParams.get("mode"), options.map((option) => option.value))

  function changeMode(nextMode: string | null) {
    if (!nextMode) return
    const nextParams = new URLSearchParams(searchParams.toString())
    nextParams.set("mode", nextMode)
    router.push(`${pathname}?${nextParams.toString()}`)
  }

  return (
    <Select value={currentMode} onValueChange={changeMode} items={options}>
      <SelectTrigger size="sm" aria-label="Mode" className="max-md:data-[size=sm]:h-11">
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
