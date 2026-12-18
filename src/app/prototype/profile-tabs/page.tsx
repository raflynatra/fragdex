import { Suspense } from "react"
import { assertDevOnly } from "@/components/prototype/dev-only"
import { pickVariant } from "@/components/prototype/variant"
import { VariantSwitcher } from "@/components/prototype/variant-switcher"
import { loadShellData } from "@/components/prototype/shell/shell-data"
import { ShellA } from "@/components/prototype/shell/variant-a"
import type { NavItem } from "@/components/prototype/shell/parts"
import { loadProfileTabsData } from "@/components/prototype/profile-tabs/data"
import { FilterBar, PlaceholderHero, Pagination } from "@/components/prototype/profile-tabs/controls"
import { DataTable, type TablePattern } from "@/components/prototype/profile-tabs/table"
import { buildTabSpec, stackColumns, TABS, type Tab, type TabQuery } from "@/components/prototype/profile-tabs/tab-specs"

const variants = [
  { key: "a", label: "Scroll + sticky first column" },
  { key: "b", label: "Priority columns + expand" },
  { key: "c", label: "Table, cards on mobile" },
]
const patternOfVariant: Record<string, TablePattern> = { a: "scroll", b: "priority", c: "cards" }

/**
 * `?v=a|b|c` table pattern, `?tab=matches|agents|maps|weapons|teammates`, `?player=name-tag`, plus Mode/Act from the shell.
 * Tab filters: `result`, `map`, `agent` (Matches), `min` (others), `page` (Matches). `?h2h=muted` keeps the all-empty Head-to-Head column.
 */
async function ProfileTabsPrototype({ searchParams }: { searchParams: PageProps<"/prototype/profile-tabs">["searchParams"] }) {
  const rawQuery = await searchParams
  const text = (name: string) => (typeof rawQuery[name] === "string" ? (rawQuery[name] as string) : "")
  const params = new URLSearchParams(Object.entries(rawQuery).flatMap(([name, value]) => (typeof value === "string" ? [[name, value]] : [])))
  const pattern = patternOfVariant[pickVariant(rawQuery.v, variants.map((variant) => variant.key))]
  const tab: Tab = (TABS as readonly string[]).includes(text("tab")) ? (text("tab") as Tab) : "matches"
  const shell = await loadShellData("owner")
  const data = loadProfileTabsData(shell, { player: text("player") || undefined, mode: text("mode") || undefined, act: text("act") || undefined })
  const query: TabQuery = {
    squadSlug: shell.squad.slug, result: text("result"), mapId: text("map"), agentId: text("agent"),
    min: Math.max(1, Number(text("min")) || 1), page: Math.max(1, Number(text("page")) || 1), h2h: text("h2h") === "muted" ? "muted" : "hide",
  }
  const href = (overrides: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [name, value] of Object.entries(overrides)) { if (value === null) next.delete(name); else next.set(name, value) }
    return `/prototype/profile-tabs?${next}`
  }
  const nav: NavItem[] = [{ key: "home", label: "Home" }, { key: "squad", label: "Squad" }, { key: "compare", label: "Compare" }].map((item) => ({ ...item, href: "/prototype/shell", isCurrent: false }))
  const spec = buildTabSpec(tab, data, query)
  const emptyMessage = spec.total === 0 ? `No ${tab} in this Mode and Act yet.` : "No rows match these filters."
  return (
    <ShellA data={shell} nav={nav}>
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-4 px-4 py-6 sm:px-6">
        <PlaceholderHero data={data} tab={tab} href={href} />
        <FilterBar tab={tab} data={data} players={shell.entries.map((entry) => entry.riotId)} query={query} params={params} />
        {spec.rows.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">{emptyMessage}</p>
        ) : (
          <DataTable pattern={pattern} label={tab} columns={spec.columns} rows={spec.rows} rowKey={spec.rowKey} groupOf={spec.groupOf} />
        )}
        {spec.paging && spec.rows.length > 0 && <Pagination paging={spec.paging} href={href} />}
        {spec.notes.length > 0 && <ul className="space-y-1 text-xs text-muted-foreground">{spec.notes.map((note) => <li key={note}>{note}</li>)}</ul>}
        {spec.stacks && spec.stacks.length > 0 && (
          <section className="space-y-2">
            <h2 className="font-display text-lg font-semibold uppercase tracking-wider">Stacks</h2>
            <DataTable pattern={pattern} label="Stacks" columns={stackColumns} rows={spec.stacks} rowKey={(stack) => stack.members.map((member) => member.puuid).join("|")} />
          </section>
        )}
      </main>
    </ShellA>
  )
}

export default function ProfileTabsPrototypePage({ searchParams }: PageProps<"/prototype/profile-tabs">) {
  assertDevOnly()
  return (
    <>
      <Suspense><VariantSwitcher variants={variants} /></Suspense>
      <Suspense><ProfileTabsPrototype searchParams={searchParams} /></Suspense>
    </>
  )
}
