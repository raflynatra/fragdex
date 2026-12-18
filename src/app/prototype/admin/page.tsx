import { Suspense } from "react"
import { assertDevOnly } from "@/components/prototype/dev-only"
import { pickVariant } from "@/components/prototype/variant"
import { VariantSwitcher } from "@/components/prototype/variant-switcher"
import { loadAdminData } from "@/components/prototype/admin/data"
import { AdminA } from "@/components/prototype/admin/variant-a"
import { AdminB } from "@/components/prototype/admin/variant-b"
import { AdminC } from "@/components/prototype/admin/variant-c"
import type { Preview } from "@/components/prototype/admin/parts"
import { ShellA } from "@/components/prototype/shell/variant-a"

const variants = [
  { key: "a", label: "One page, stacked" },
  { key: "b", label: "Tabs" },
  { key: "c", label: "User master-detail" },
]

/** `?v=a|b|c`; `?show=confirm` opens the first Creator's Revoke confirm. Nothing is written. */
async function AdminPrototype({ searchParams }: { searchParams: PageProps<"/prototype/admin">["searchParams"] }) {
  const query = await searchParams
  const variantKey = pickVariant(query.v, variants.map((variant) => variant.key))
  const data = await loadAdminData()
  const preview: Preview = query.show === "confirm" ? "confirm" : null
  const Body = { a: AdminA, b: AdminB, c: AdminC }[variantKey]!
  // Admin sits outside a Squad: the nav row holds just "Admin" and the Mode/Act filters are dropped.
  return (
    <ShellA data={data.shell} hideFilters nav={[{ key: "admin", label: "Admin", href: "/prototype/admin", isCurrent: true }]}>
      <Body data={data} preview={preview} />
    </ShellA>
  )
}

export default function AdminPrototypePage({ searchParams }: PageProps<"/prototype/admin">) {
  assertDevOnly()
  return (
    <>
      <Suspense><VariantSwitcher variants={variants} /></Suspense>
      <Suspense><AdminPrototype searchParams={searchParams} /></Suspense>
    </>
  )
}
