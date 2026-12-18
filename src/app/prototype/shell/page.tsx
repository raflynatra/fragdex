import { Suspense } from "react"
import { assertDevOnly } from "@/components/prototype/dev-only"
import { pickVariant } from "@/components/prototype/variant"
import { VariantSwitcher } from "@/components/prototype/variant-switcher"
import { SampleBody } from "@/components/prototype/shell/sample-body"
import { loadShellData } from "@/components/prototype/shell/shell-data"
import { ShellA } from "@/components/prototype/shell/variant-a"
import { ShellB } from "@/components/prototype/shell/variant-b"
import { ShellC } from "@/components/prototype/shell/variant-c"
import type { NavItem } from "@/components/prototype/shell/parts"

const variants = [
  { key: "a", label: "Two-tier top bar" },
  { key: "b", label: "Sidebar" },
  { key: "c", label: "Slim bar + bottom tabs" },
]
const pages = [{ key: "home", label: "Home" }, { key: "squad", label: "Squad" }, { key: "compare", label: "Compare" }]

/** `?v=a|b|c` variant, `?page=home|squad|compare` active nav item, `?as=member` previews the Member (non-Owner) menus. */
async function ShellPrototype({ searchParams }: { searchParams: PageProps<"/prototype/shell">["searchParams"] }) {
  const query = await searchParams
  const variantKey = pickVariant(query.v, variants.map((variant) => variant.key))
  const pageKey = pickVariant(query.page, pages.map((page) => page.key))
  const data = await loadShellData(query.as === "member" ? "member" : "owner")
  const nav: NavItem[] = pages.map((page) => {
    const nextParams = new URLSearchParams(Object.entries(query).flatMap(([name, value]) => (typeof value === "string" ? [[name, value]] : [])))
    nextParams.set("page", page.key)
    return { key: page.key, label: page.label, href: `/prototype/shell?${nextParams}`, isCurrent: page.key === pageKey }
  })
  const body = <SampleBody data={data} pageLabel={pages.find((page) => page.key === pageKey)!.label} />
  const Shell = { a: ShellA, b: ShellB, c: ShellC }[variantKey]!
  return <Shell data={data} nav={nav}>{body}</Shell>
}

export default function ShellPrototypePage({ searchParams }: PageProps<"/prototype/shell">) {
  assertDevOnly()
  return (
    <>
      <Suspense><VariantSwitcher variants={variants} /></Suspense>
      <Suspense><ShellPrototype searchParams={searchParams} /></Suspense>
    </>
  )
}
