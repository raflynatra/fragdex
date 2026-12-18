import { Suspense } from "react"
import { assertDevOnly } from "@/components/prototype/dev-only"
import { loadCompareData } from "@/components/prototype/compare/load"
import { CompareA } from "@/components/prototype/compare/variant-a"
import { CompareB } from "@/components/prototype/compare/variant-b"
import { CompareC } from "@/components/prototype/compare/variant-c"
import type { NavItem } from "@/components/prototype/shell/parts"
import { loadShellData } from "@/components/prototype/shell/shell-data"
import { ShellA } from "@/components/prototype/shell/variant-a"
import { pickVariant } from "@/components/prototype/variant"
import { VariantSwitcher } from "@/components/prototype/variant-switcher"

const variants = [
  { key: "a", label: "Grouped table" },
  { key: "b", label: "Player cards + bars" },
  { key: "c", label: "Baseline + deltas" },
]

/** `?v=a|b|c`, `?players=name-tag,name-tag` (default: the 3 most-played), `?base=name#tag` (variant C baseline), `?mode`/`?act`. */
async function ComparePrototype({ searchParams }: { searchParams: PageProps<"/prototype/compare">["searchParams"] }) {
  const query = await searchParams
  const variantKey = pickVariant(query.v, variants.map((variant) => variant.key))
  const [shellData, data] = await Promise.all([loadShellData("owner"), loadCompareData(query)])
  const base = new URLSearchParams(Object.entries(query).flatMap(([name, value]) => (typeof value === "string" && name !== "base" ? [[name, value]] : [])))
  if (typeof query.base === "string") base.set("base", query.base)
  const nav: NavItem[] = [{ key: "home", label: "Home" }, { key: "squad", label: "Squad" }, { key: "compare", label: "Compare" }]
    .map((item) => ({ ...item, href: `/prototype/shell?page=${item.key}`, isCurrent: item.key === "compare" }))
  const baseForLinks = new URLSearchParams(base)
  baseForLinks.set("v", variantKey)
  return (
    <ShellA data={shellData} nav={nav}>
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-4 px-4 py-6 sm:px-6">
        <h1 className="font-display text-2xl font-bold uppercase tracking-wider">Compare</h1>
        {data.players.length < 2 ? <p className="text-sm text-muted-foreground">Add a friend to compare. Pick at least two Tracked Players.</p>
          : variantKey === "a" ? <CompareA data={data} base={baseForLinks} />
          : variantKey === "b" ? <CompareB data={data} base={baseForLinks} />
          : <CompareC data={data} base={baseForLinks} baselineRiotId={typeof query.base === "string" ? query.base : null} />}
      </main>
    </ShellA>
  )
}

export default function CompareProtoPage({ searchParams }: PageProps<"/prototype/compare">) {
  assertDevOnly()
  return (
    <>
      <Suspense><VariantSwitcher variants={variants} /></Suspense>
      <Suspense><ComparePrototype searchParams={searchParams} /></Suspense>
    </>
  )
}
