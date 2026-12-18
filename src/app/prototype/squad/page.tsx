import { Suspense } from "react"
import { assertDevOnly } from "@/components/prototype/dev-only"
import { pickVariant } from "@/components/prototype/variant"
import { VariantSwitcher } from "@/components/prototype/variant-switcher"
import { loadShellData } from "@/components/prototype/shell/shell-data"
import { ShellA } from "@/components/prototype/shell/variant-a"
import type { NavItem } from "@/components/prototype/shell/parts"
import { loadSquadData } from "@/components/prototype/squad/data"
import { SquadA } from "@/components/prototype/squad/variant-a"
import { SquadB } from "@/components/prototype/squad/variant-b"
import { SquadC } from "@/components/prototype/squad/variant-c"

const variants = [
  { key: "a", label: "Medal table" },
  { key: "b", label: "Awards ledger" },
  { key: "c", label: "Trophy cabinet" },
]
const nav: NavItem[] = [
  { key: "home", label: "Home", href: "/prototype/shell?page=home", isCurrent: false },
  { key: "squad", label: "Squad", href: "/prototype/squad", isCurrent: true },
  { key: "compare", label: "Compare", href: "/prototype/shell?page=compare", isCurrent: false },
]

/** `?v=a|b|c` variant, `?mode=` / `?act=` filters (the shell's Mode/Act selects set them), `?as=member` previews the Member menus. */
async function SquadPrototype({ searchParams }: { searchParams: PageProps<"/prototype/squad">["searchParams"] }) {
  const query = await searchParams
  const variantKey = pickVariant(query.v, variants.map((variant) => variant.key))
  const [shellData, squadData] = await Promise.all([
    loadShellData(query.as === "member" ? "member" : "owner"),
    loadSquadData(typeof query.mode === "string" ? query.mode : undefined, typeof query.act === "string" ? query.act : undefined),
  ])
  const Variant = { a: SquadA, b: SquadB, c: SquadC }[variantKey]!
  return <ShellA data={shellData} nav={nav}><Variant data={squadData} /></ShellA>
}

export default function SquadPrototypePage({ searchParams }: PageProps<"/prototype/squad">) {
  assertDevOnly()
  return (
    <>
      <Suspense><VariantSwitcher variants={variants} /></Suspense>
      <Suspense><SquadPrototype searchParams={searchParams} /></Suspense>
    </>
  )
}
