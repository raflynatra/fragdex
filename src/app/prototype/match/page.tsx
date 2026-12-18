import { Suspense } from "react"
import { assertDevOnly } from "@/components/prototype/dev-only"
import { pickVariant } from "@/components/prototype/variant"
import { VariantSwitcher } from "@/components/prototype/variant-switcher"
import { loadMatch } from "@/components/prototype/match/data"
import { MatchA } from "@/components/prototype/match/variant-a"
import { MatchB } from "@/components/prototype/match/variant-b"
import { MatchC } from "@/components/prototype/match/variant-c"
import type { MatchTab } from "@/components/prototype/match/types"
import { loadShellData } from "@/components/prototype/shell/shell-data"
import { ShellA } from "@/components/prototype/shell/variant-a"

const variants = [
  { key: "a", label: "Tidy tabs" },
  { key: "b", label: "Mobile-first versus" },
  { key: "c", label: "One-page report" },
]

/** `?v=a|b|c`, `?m=<matchId>` (default: latest Match with Tracked Players), `?tab=rounds|economy` (A, B), `?round=N`. Wrapped in the chosen shell A. */
async function MatchPrototype({ searchParams }: { searchParams: PageProps<"/prototype/match">["searchParams"] }) {
  const query = await searchParams
  const variantKey = pickVariant(query.v, variants.map((variant) => variant.key))
  const tab: MatchTab = query.tab === "rounds" || query.tab === "economy" ? query.tab : "scoreboard"
  const [data, proto] = await Promise.all([loadShellData("owner"), loadMatch(query)])
  const hrefWith = (changes: Record<string, string | null>) => {
    const params = new URLSearchParams(Object.entries(query).flatMap(([name, value]) => (typeof value === "string" ? [[name, value]] : [])))
    params.set("m", proto.match.matchId)
    for (const [name, value] of Object.entries(changes)) { if (value === null) params.delete(name); else params.set(name, value) }
    return `/prototype/match?${params}`
  }
  const nav = [{ key: "home", label: "Home" }, { key: "squad", label: "Squad" }, { key: "compare", label: "Compare" }].map((item) => ({ ...item, href: `/prototype/shell?page=${item.key}`, isCurrent: false }))
  const props = {
    proto, tab,
    tabHref: (nextTab: MatchTab) => hrefWith({ tab: nextTab === "scoreboard" ? null : nextTab, round: null }),
    roundHref: (roundNo: number) => hrefWith({ tab: variantKey === "c" ? null : "rounds", round: String(roundNo) }),
  }
  const Variant = { a: MatchA, b: MatchB, c: MatchC }[variantKey]!
  return <ShellA data={data} nav={nav}><Variant {...props} /></ShellA>
}

export default function MatchPrototypePage({ searchParams }: PageProps<"/prototype/match">) {
  assertDevOnly()
  return (
    <>
      <Suspense><VariantSwitcher variants={variants} /></Suspense>
      <Suspense><MatchPrototype searchParams={searchParams} /></Suspense>
    </>
  )
}
