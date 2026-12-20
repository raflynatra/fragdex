"use client"

import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

const ALL = "all"
type Option = { value: string; label: string }

function FilterSelect({ label, param, options }: { label: string; param: string; options: Option[] }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const currentValue = options.some((option) => option.value === searchParams.get(param)) ? searchParams.get(param)! : ALL

  function changeFilter(nextValue: string | null) {
    if (!nextValue) return
    const nextParams = new URLSearchParams(searchParams.toString())
    if (nextValue === ALL) nextParams.delete(param)
    else nextParams.set(param, nextValue)
    nextParams.delete("page") // a new filter starts at the newest Matches
    const queryString = nextParams.toString()
    router.push(queryString ? `${pathname}?${queryString}` : pathname)
  }

  return (
    <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-muted-foreground">
      <span aria-hidden>{label}</span>
      <Select value={currentValue} onValueChange={changeFilter} items={options}>
        <SelectTrigger size="sm" aria-label={label} className="min-w-28 text-sm normal-case tracking-normal text-foreground max-md:data-[size=sm]:h-11">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  )
}

/** Matches tab filters (shadcn Select, like Mode and Act). Each sets its search param; the page goes back to the first page. */
export function MatchFilters({ maps, agents }: { maps: Option[]; agents: Option[] }) {
  return (
    <div role="group" aria-label="Filter Matches" className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <FilterSelect label="Result" param="result" options={[{ value: ALL, label: "All" }, { value: "W", label: "Victory" }, { value: "L", label: "Defeat" }, { value: "D", label: "Draw" }]} />
      <FilterSelect label="Map" param="map" options={[{ value: ALL, label: "All maps" }, ...maps]} />
      <FilterSelect label="Agent" param="agent" options={[{ value: ALL, label: "All agents" }, ...agents]} />
    </div>
  )
}
