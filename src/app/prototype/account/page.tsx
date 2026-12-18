import { Suspense } from "react"
import { assertDevOnly } from "@/components/prototype/dev-only"
import { pickVariant } from "@/components/prototype/variant"
import { VariantSwitcher } from "@/components/prototype/variant-switcher"
import { loadAccountData } from "@/components/prototype/account/data"
import { AccountA } from "@/components/prototype/account/variant-a"
import { AccountB } from "@/components/prototype/account/variant-b"
import { AccountC } from "@/components/prototype/account/variant-c"
import type { PreviewState } from "@/components/prototype/account/parts"
import { ShellA } from "@/components/prototype/shell/variant-a"

const variants = [
  { key: "a", label: "Stacked sections" },
  { key: "b", label: "Squads table + side panel" },
  { key: "c", label: "Squad master-detail" },
]
const previews: PreviewState[] = ["leave", "delete", "blocked"]

/**
 * `?v=a|b|c`; `?as=member` makes every role Member (Leave and Delete account unblocked);
 * `?show=leave|delete|blocked` opens the first Member Squad's Leave confirm, the Delete confirm, or the Delete outcome. Nothing is written.
 */
async function AccountPrototype({ searchParams }: { searchParams: PageProps<"/prototype/account">["searchParams"] }) {
  const query = await searchParams
  const variantKey = pickVariant(query.v, variants.map((variant) => variant.key))
  const data = await loadAccountData(query.as === "member" ? "member" : "owner")
  const preview = previews.find((state) => state === query.show) ?? null
  const Body = { a: AccountA, b: AccountB, c: AccountC }[variantKey]!
  // Account sits outside a Squad: the nav row holds just "Account" and the Mode/Act filters are dropped.
  return (
    <ShellA data={data.shell} hideFilters nav={[{ key: "account", label: "Account", href: "/prototype/account", isCurrent: true }]}>
      <Body data={data} preview={preview} />
    </ShellA>
  )
}

export default function AccountPrototypePage({ searchParams }: PageProps<"/prototype/account">) {
  assertDevOnly()
  return (
    <>
      <Suspense><VariantSwitcher variants={variants} /></Suspense>
      <Suspense><AccountPrototype searchParams={searchParams} /></Suspense>
    </>
  )
}
