import { Suspense } from "react"
import { assertDevOnly } from "@/components/prototype/dev-only"
import { pickVariant } from "@/components/prototype/variant"
import { VariantSwitcher } from "@/components/prototype/variant-switcher"
import { loadShellData } from "@/components/prototype/shell/shell-data"
import { ShellA } from "@/components/prototype/shell/variant-a"
import { loadProfileProto } from "@/components/prototype/profile/profile-data"
import { ProfileA } from "@/components/prototype/profile/variant-a"
import { ProfileB } from "@/components/prototype/profile/variant-b"
import { ProfileC } from "@/components/prototype/profile/variant-c"

const variants = [
  { key: "a", label: "Compact band" },
  { key: "b", label: "Standing board" },
  { key: "c", label: "Summary first" },
]

/** `?v=a|b|c` variant, `?p=name-tag` player (default: most Matches), `mode` / `act` from the shell filters. Wrapped in the chosen shell A. */
async function ProfilePrototype({ searchParams }: { searchParams: PageProps<"/prototype/profile">["searchParams"] }) {
  const query = await searchParams
  const variantKey = pickVariant(query.v, variants.map((variant) => variant.key))
  const shellData = await loadShellData("owner")
  const proto = await loadProfileProto(query, shellData.squad.slug)
  const keptParams = new URLSearchParams(Object.entries(query).flatMap(([name, value]) => (typeof value === "string" && name !== "p" ? [[name, value]] : [])))
  const profileHref = (segment: string) => `/prototype/profile?${new URLSearchParams([...keptParams, ["p", segment]])}`
  const data = { ...shellData, players: proto.players.map((player) => ({ riotId: player.riotId, href: profileHref(player.segment) })) }
  const nav = ["Home", "Squad", "Compare"].map((label) => ({ key: label, label, href: `/prototype/shell?page=${label.toLowerCase()}`, isCurrent: false }))
  const Profile = { a: ProfileA, b: ProfileB, c: ProfileC }[variantKey]!
  return <ShellA data={data} nav={nav}><Profile proto={proto} /></ShellA>
}

export default function ProfilePrototypePage({ searchParams }: PageProps<"/prototype/profile">) {
  assertDevOnly()
  return (
    <>
      <Suspense><VariantSwitcher variants={variants} /></Suspense>
      <Suspense><ProfilePrototype searchParams={searchParams} /></Suspense>
    </>
  )
}
