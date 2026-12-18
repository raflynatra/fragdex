import { Suspense } from "react"
import { assertDevOnly } from "@/components/prototype/dev-only"
import { pickVariant } from "@/components/prototype/variant"
import { VariantSwitcher } from "@/components/prototype/variant-switcher"
import { loadPublicData, type PublicPageKey } from "@/components/prototype/public/data"
import { PublicBar, StateStrip } from "@/components/prototype/public/parts"
import { buildScreen } from "@/components/prototype/public/screen"
import { PublicA } from "@/components/prototype/public/variant-a"
import { PublicB } from "@/components/prototype/public/variant-b"
import { PublicC } from "@/components/prototype/public/variant-c"
import { PublicD, PublicDNav } from "@/components/prototype/public/variant-d"
import { WelcomeA, WelcomeB, WelcomeC } from "@/components/prototype/public/welcome"

const variants = [
  { key: "a", label: "Centred card" },
  { key: "b", label: "Split panel" },
  { key: "c", label: "Editorial" },
  { key: "d", label: "Matches landing A" },
]
const pageKeys: PublicPageKey[] = ["welcome", "landing", "sign-in", "invite"]
const defaultStates: Record<PublicPageKey, string> = { welcome: "default", landing: "many", "sign-in": "default", invite: "valid" }

/** `?v=a|b|c`, `?page=welcome|landing|sign-in|invite`, `?state=` (landing many|one|none|creator; sign-in default|invite|error|redirecting; invite valid|joining|signed-out|member|invalid). Nothing is sent or written. */
async function PublicPrototype({ searchParams }: { searchParams: PageProps<"/prototype/public">["searchParams"] }) {
  const query = await searchParams
  const variantKey = pickVariant(query.v, variants.map((variant) => variant.key))
  const page = pickVariant(query.page, pageKeys) as PublicPageKey
  const state = typeof query.state === "string" ? query.state : defaultStates[page]
  const data = await loadPublicData()
  const Body = { a: PublicA, b: PublicB, c: PublicC, d: PublicA }[variantKey]!
  const Welcome = { a: WelcomeA, b: WelcomeB, c: WelcomeC, d: WelcomeA }[variantKey]!
  const isD = variantKey === "d"
  const screen = page === "welcome" ? null : buildScreen({ page, state, v: variantKey }, data)
  return (
    <>
      {screen && (isD ? <PublicDNav shell={screen.signedIn ? data.shell : null} /> : <PublicBar shell={screen.signedIn ? data.shell : null} />)}
      <StateStrip current={{ v: variantKey, page, state }} />
      {screen ? (isD ? <PublicD screen={screen} page={page} /> : <Body screen={screen} />) : <Welcome />}
    </>
  )
}

export default function PublicPrototypePage({ searchParams }: PageProps<"/prototype/public">) {
  assertDevOnly()
  return (
    <>
      <Suspense><VariantSwitcher variants={variants} /></Suspense>
      <Suspense><PublicPrototype searchParams={searchParams} /></Suspense>
    </>
  )
}
