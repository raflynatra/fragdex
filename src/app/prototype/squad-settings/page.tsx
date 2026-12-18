import { Suspense } from "react"
import { assertDevOnly } from "@/components/prototype/dev-only"
import { pickVariant } from "@/components/prototype/variant"
import { VariantSwitcher } from "@/components/prototype/variant-switcher"
import { loadShellData } from "@/components/prototype/shell/shell-data"
import { ShellA } from "@/components/prototype/shell/variant-a"
import type { NavItem } from "@/components/prototype/shell/parts"
import { loadSettingsData } from "@/components/prototype/squad-settings/data"
import { MemberNotFound, SettingsA, SettingsB, SettingsC } from "@/components/prototype/squad-settings/variants"

const variants = [
  { key: "a", label: "One page" },
  { key: "b", label: "Tabs" },
  { key: "c", label: "Overview + rail" },
]

/** `?v=a|b|c`, `?as=member` (Owner-only page: a 404), `?key=none|valid|checking|invalid` previews the API Key states, `?tab=players|members|api-key|squad` (B). */
async function SquadSettingsPrototype({ searchParams }: { searchParams: PageProps<"/prototype/squad-settings">["searchParams"] }) {
  const query = await searchParams
  const text = (name: string) => (typeof query[name] === "string" ? (query[name] as string) : "")
  const variantKey = pickVariant(query.v, variants.map((variant) => variant.key))
  const isMember = text("as") === "member"
  const shell = await loadShellData(isMember ? "member" : "owner")
  const data = loadSettingsData(text("key") || undefined)
  const tabHref = (tab: string) => {
    const next = new URLSearchParams(Object.entries(query).flatMap(([name, value]) => (typeof value === "string" ? [[name, value]] : [])))
    next.set("tab", tab)
    return `/prototype/squad-settings?${next}`
  }
  const nav: NavItem[] = [{ key: "home", label: "Home" }, { key: "squad", label: "Squad" }, { key: "compare", label: "Compare" }].map((item) => ({ ...item, href: "/prototype/shell", isCurrent: false }))
  return (
    <ShellA data={shell} nav={nav}>
      {isMember ? <MemberNotFound /> : variantKey === "a" ? <SettingsA data={data} /> : variantKey === "b" ? <SettingsB data={data} tab={text("tab")} tabHref={tabHref} /> : <SettingsC data={data} />}
    </ShellA>
  )
}

export default function SquadSettingsPrototypePage({ searchParams }: PageProps<"/prototype/squad-settings">) {
  assertDevOnly()
  return (
    <>
      <Suspense><VariantSwitcher variants={variants} /></Suspense>
      <Suspense><SquadSettingsPrototype searchParams={searchParams} /></Suspense>
    </>
  )
}
