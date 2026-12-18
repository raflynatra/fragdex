import { Suspense } from "react"
import { assertDevOnly } from "@/components/prototype/dev-only"
import { pickVariant } from "@/components/prototype/variant"
import { VariantSwitcher } from "@/components/prototype/variant-switcher"
import { loadShellData } from "@/components/prototype/shell/shell-data"
import { ShellA } from "@/components/prototype/shell/variant-a"
import type { NavItem } from "@/components/prototype/shell/parts"
import { loadHomeData } from "@/components/prototype/squad-home/home-data"
import { SquadHomeA } from "@/components/prototype/squad-home/variant-a"
import { SquadHomeB } from "@/components/prototype/squad-home/variant-b"
import { SquadHomeC } from "@/components/prototype/squad-home/variant-c"

const variants = [
  { key: "a", label: "Roster board" },
  { key: "b", label: "Uniform cards" },
  { key: "c", label: "Activity first" },
]

/** `?v=a|b|c`; `?mode=` and `?act=` work as in production (the shell's Mode/Act selects set them). */
async function SquadHomePrototype({ searchParams }: { searchParams: PageProps<"/prototype/squad-home">["searchParams"] }) {
  const query = await searchParams
  const variantKey = pickVariant(query.v, variants.map((variant) => variant.key))
  const shell = await loadShellData("owner")
  const data = await loadHomeData(shell, query)
  const keptParams = new URLSearchParams(Object.entries(query).flatMap(([name, value]) => (typeof value === "string" ? [[name, value]] : [])))
  keptParams.set("page", "home")
  const nav: NavItem[] = [
    { key: "home", label: "Home", href: `/prototype/squad-home?${keptParams}`, isCurrent: true },
    { key: "squad", label: "Squad", href: "/prototype/shell?page=squad", isCurrent: false },
    { key: "compare", label: "Compare", href: "/prototype/shell?page=compare", isCurrent: false },
  ]
  const Home = { a: SquadHomeA, b: SquadHomeB, c: SquadHomeC }[variantKey]!
  return <ShellA data={shell} nav={nav}><Home data={data} /></ShellA>
}

export default function SquadHomePrototypePage({ searchParams }: PageProps<"/prototype/squad-home">) {
  assertDevOnly()
  return (
    <>
      <Suspense><VariantSwitcher variants={variants} /></Suspense>
      <Suspense><SquadHomePrototype searchParams={searchParams} /></Suspense>
    </>
  )
}
