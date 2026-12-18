import type { ReactNode } from "react"
import { Eye, Lock, MailCheck, ShieldCheck, Swords, Users } from "lucide-react"
import { cn } from "cn"
import { buttonVariants } from "@/components/ui/button"
import { DiscordIcon, ProviderButtons } from "./parts"
import { agentUrl, AwardsShot, CompareShot, HomeShot, mapSplashUrl, MatchShot } from "./welcome-shots"

/** Signed-out landing at `/`, as a marketing page. Independent of the sign-in, Squad picker and invite styles. */

const features = {
  standing: { id: "standing", title: "See who is carrying", text: "Squad Standing ranks every player against your friends for a stat, in a Mode and Act. The Squad stands in for global percentiles, so the numbers mean something to you." },
  match: { id: "matches", title: "Every Match, round by round", text: "Open any Match your Squad played together: the scoreboard, who opened the rounds, and how the economy went." },
  awards: { id: "awards", title: "Awards and Records, on the wall", text: "Whoever leads a stat holds its Award until someone takes it. Records keep the best single Match and the best day, linked to the Match it happened in." },
  compare: { id: "compare", title: "Settle it side by side", text: "Put up to four players next to each other. The leader of each stat lights up in teal; players with few Matches are marked thin and never take the lead." },
}
const steps = [
  { icon: MailCheck, title: "Sign in", text: "Use Discord or Google. Two accounts with the same verified email reach the same Fragdex account." },
  { icon: Users, title: "Get an Invite Link", text: "Ask a friend who is already in a Squad for theirs. Open it, and you join." },
  { icon: Eye, title: "See your Squad", text: "You land on the Squad Home with its Standing, Awards, Matches and Compare." },
]
const faqs = [
  { question: "Can I create a Squad?", answer: "Only approved Creators can create a Squad. If you are not one, you join an existing Squad through a friend's Invite Link." },
  { question: "Who can see my stats?", answer: "Only Members of your Squad. Squads are private, and there is no public global ladder." },
  { question: "Where does the data come from?", answer: "Match data comes from HenrikDev, an unofficial Valorant API, using the API Key of the Squad's Owner. Agent and map images come from valorant-api.com." },
  { question: "Is this affiliated with Riot Games?", answer: "No. Fragdex isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games." },
]

const navLinks = [{ href: "#features", label: "Features" }, { href: "#how", label: "How it works" }, { href: "#faq", label: "FAQ" }]

function LandingNav() {
  return (
    <header className="sticky top-7 z-30 border-b border-border bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-4 sm:px-6">
        <a href="#top" className="rounded-md font-display text-xl font-bold tracking-wider outline-none focus-visible:ring-2 focus-visible:ring-ring">FRAGDEX</a>
        <nav aria-label="Sections" className="hidden gap-5 text-sm text-muted-foreground md:flex">{navLinks.map((link) => <a key={link.href} href={link.href} className="hover:text-foreground">{link.label}</a>)}</nav>
        <a href="#join" className={buttonVariants({ size: "sm", className: "ml-auto" })}>Sign in</a>
      </div>
    </header>
  )
}

function HeroCtas({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-3", className)}>
      <a href="#join" className={buttonVariants({ className: "h-11 gap-2 px-5 text-base" })}><DiscordIcon />Sign in with Discord</a>
      <a href="#how" className={buttonVariants({ variant: "outline", className: "h-11 px-5 text-base" })}>See how it works</a>
    </div>
  )
}

const SectionTitle = ({ id, eyebrow, children, className }: { id?: string; eyebrow: string; children: ReactNode; className?: string }) => (
  <div id={id} className={cn("scroll-mt-28", className)}>
    <p className="mb-2 font-display text-xs font-semibold uppercase tracking-widest text-primary">{eyebrow}</p>
    <h2 className="font-display text-3xl font-bold uppercase leading-tight sm:text-4xl">{children}</h2>
  </div>
)

function Steps({ className }: { className?: string }) {
  return (
    <ol className={cn("grid gap-4 md:grid-cols-3", className)}>
      {steps.map((step, stepIndex) => (
        <li key={step.title} className="rounded-xl border border-border bg-card p-5">
          <div className="mb-3 flex items-center gap-3"><span className="grid size-9 place-items-center rounded-full bg-primary/15 font-mono text-sm text-primary">{stepIndex + 1}</span><step.icon className="size-5 text-muted-foreground" aria-hidden /></div>
          <h3 className="font-display text-xl font-semibold">{step.title}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{step.text}</p>
        </li>
      ))}
    </ol>
  )
}

const CreatorNote = () => <p className="flex items-start gap-2 rounded-lg border border-dashed border-border px-4 py-3 text-sm text-muted-foreground"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />Squads are created by approved Creators only. No Creator in your group yet? You can&apos;t join or create a Squad until a friend sends you an Invite Link.</p>

function Faq({ className }: { className?: string }) {
  return (
    <div className={cn("divide-y divide-border rounded-xl border border-border bg-card", className)}>
      {faqs.map((faq) => (
        <details key={faq.question} className="group px-5 py-4">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium outline-none focus-visible:underline">{faq.question}<span aria-hidden className="text-primary transition-transform group-open:rotate-45">+</span></summary>
          <p className="mt-2 text-sm text-muted-foreground">{faq.answer}</p>
        </details>
      ))}
    </div>
  )
}

function FinalCta({ withArt = false }: { withArt?: boolean }) {
  return (
    <section id="join" className="relative scroll-mt-20 overflow-hidden border-t border-border bg-gradient-to-b from-primary/10 to-transparent px-4 py-16 sm:py-24">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {withArt && <img src={mapSplashUrl("Lotus")} alt="" width={1920} height={1080} loading="lazy" className="absolute inset-0 size-full object-cover opacity-25" />}
      {withArt && <div className="absolute inset-0 bg-gradient-to-b from-background via-background/60 to-background" aria-hidden />}
      <div className="relative mx-auto flex max-w-xl flex-col items-center gap-5 text-center">
        <h2 className="font-display text-4xl font-bold uppercase leading-tight sm:text-5xl">Ready to see who&apos;s carrying?</h2>
        <p className="text-muted-foreground">Sign in, open a friend&apos;s Invite Link, and your Squad&apos;s stats are waiting.</p>
        <ProviderButtons className="w-full max-w-sm" />
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Lock className="size-3.5" aria-hidden />Private to your Squad. Match data via HenrikDev.</p>
      </div>
    </section>
  )
}

/** A: bold dark hero with a tilted product shot, then one centred showcase per feature. */
export function WelcomeA() {
  return (
    <div id="top" className="flex flex-1 flex-col">
      <LandingNav />
      <main className="flex-1">
        <section className="relative overflow-hidden px-4 pt-14 sm:pt-24">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={agentUrl("Jett", "fullportrait")} alt="" width={1024} height={1024} className="pointer-events-none absolute -right-24 top-0 h-[32rem] w-auto max-w-none opacity-30 [mask-image:linear-gradient(to_left,black_35%,transparent)] sm:-right-10 sm:opacity-60 lg:right-[2%]" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={agentUrl("Reyna", "fullportrait")} alt="" width={1024} height={1024} className="pointer-events-none absolute -left-24 top-0 hidden h-[32rem] w-auto max-w-none opacity-60 [mask-image:linear-gradient(to_right,black_35%,transparent)] sm:block lg:left-[2%]" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[34rem] bg-gradient-to-b from-background/50 via-background/30 to-background" aria-hidden />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[34rem] bg-[radial-gradient(ellipse_at_top,color-mix(in_oklab,var(--primary)_28%,transparent),transparent_65%)]" aria-hidden />
          <div className="relative mx-auto flex max-w-4xl flex-col items-center gap-6 text-center">
            <p className="rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">Valorant stats for your friend group</p>
            <h1 className="font-display text-5xl font-bold uppercase leading-[0.95] sm:text-7xl lg:text-8xl">Who&apos;s <span className="text-primary">carrying</span> your Squad?</h1>
            <p className="max-w-2xl text-base text-muted-foreground sm:text-lg">Fragdex tracks the Matches your friends play together: Standing, Awards, Records and head-to-head. Private to your Squad, no global ladder.</p>
            <HeroCtas className="justify-center" />
          </div>
          <div className="relative mx-auto mt-12 max-w-5xl [perspective:1800px] sm:mt-16">
            <div className="origin-top md:[transform:rotateX(14deg)_rotateZ(-1.5deg)]"><HomeShot art /></div>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-background to-transparent" aria-hidden />
          </div>
        </section>
        <section id="features" className="mx-auto flex max-w-6xl scroll-mt-28 flex-col gap-20 px-4 py-20 sm:px-6">
          {[features.match, features.awards].map((feature, featureIndex) => (
            <div key={feature.id} className="flex flex-col items-center gap-8 text-center">
              <div className="max-w-2xl"><SectionTitle eyebrow={featureIndex === 0 ? "Match detail" : "Awards and Records"}>{feature.title}</SectionTitle><p className="mt-3 text-muted-foreground">{feature.text}</p></div>
              {featureIndex === 0 ? <MatchShot art className="w-full max-w-3xl" /> : <AwardsShot art className="w-full max-w-3xl" />}
            </div>
          ))}
          <div className="grid items-center gap-8 md:grid-cols-2">
            <CompareShot art />
            <div><SectionTitle eyebrow="Compare">{features.compare.title}</SectionTitle><p className="mt-3 text-muted-foreground">{features.compare.text}</p></div>
          </div>
        </section>
        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <SectionTitle id="how" eyebrow="How it works" className="mb-6 text-center">Three steps in</SectionTitle>
          <Steps />
          <CreatorNote />
        </section>
        <section id="faq" className="mx-auto max-w-3xl scroll-mt-28 px-4 pb-20 sm:px-6"><SectionTitle eyebrow="FAQ" className="mb-6 text-center">Good to know</SectionTitle><Faq /></section>
      </main>
      <FinalCta withArt />
    </div>
  )
}

/** B: calm two-column hero, then alternating text/product rows, horizontal steps with a rule between. */
export function WelcomeB() {
  const rows = [
    { feature: features.standing, eyebrow: "Squad Standing", shot: <HomeShot /> },
    { feature: features.match, eyebrow: "Match detail", shot: <MatchShot /> },
    { feature: features.awards, eyebrow: "Awards and Records", shot: <AwardsShot /> },
    { feature: features.compare, eyebrow: "Compare", shot: <CompareShot /> },
  ]
  return (
    <div id="top" className="flex flex-1 flex-col">
      <LandingNav />
      <main className="flex-1">
        <section className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 sm:py-20 lg:grid-cols-[5fr_6fr]">
          <div className="flex flex-col gap-5">
            <p className="flex items-center gap-3 text-xs font-medium uppercase tracking-widest text-muted-foreground"><span className="h-0.5 w-8 bg-primary" aria-hidden />Valorant squad stats</p>
            <h1 className="font-display text-5xl font-semibold leading-[1.02] sm:text-6xl">Your Squad&apos;s stats, <span className="text-primary">for your Squad only.</span></h1>
            <p className="text-lg text-muted-foreground">See who tops the Standing, who holds the Awards and who wins the head-to-head, across every Match your friends play together.</p>
            <HeroCtas />
          </div>
          <div className="min-w-0 lg:-mr-24"><MatchShot className="lg:[transform:perspective(1800px)_rotateY(-8deg)]" /></div>
        </section>
        <section id="features" className="scroll-mt-28 border-y border-border bg-card/40">
          <div className="mx-auto flex max-w-7xl flex-col gap-16 px-4 py-16 sm:px-6 sm:py-24">
            {rows.map((row, rowIndex) => (
              <div key={row.feature.id} className="grid items-center gap-8 lg:grid-cols-2 lg:gap-16">
                <div className={cn("min-w-0", rowIndex % 2 === 1 && "lg:order-2")}><SectionTitle eyebrow={row.eyebrow}>{row.feature.title}</SectionTitle><p className="mt-3 max-w-lg text-muted-foreground">{row.feature.text}</p></div>
                <div className="min-w-0">{row.shot}</div>
              </div>
            ))}
          </div>
        </section>
        <section id="how" className="mx-auto max-w-7xl scroll-mt-28 px-4 py-16 sm:px-6 sm:py-24">
          <SectionTitle eyebrow="How it works" className="mb-8">Sign in. Get invited. You&apos;re in.</SectionTitle>
          <ol className="grid gap-8 border-t border-border pt-6 md:grid-cols-3">
            {steps.map((step, stepIndex) => <li key={step.title}><p className="font-mono text-sm text-primary">0{stepIndex + 1}</p><h3 className="mt-1 font-display text-2xl font-semibold">{step.title}</h3><p className="mt-1 text-sm text-muted-foreground">{step.text}</p></li>)}
          </ol>
          <CreatorNote />
        </section>
        <section id="faq" className="mx-auto grid max-w-7xl scroll-mt-28 gap-8 px-4 pb-20 sm:px-6 lg:grid-cols-[4fr_7fr]"><SectionTitle eyebrow="FAQ">Questions, answered</SectionTitle><Faq /></section>
      </main>
      <FinalCta />
    </div>
  )
}

const tile = "min-w-0 overflow-hidden rounded-2xl border border-border bg-card p-5 sm:p-6"
const TileText = ({ eyebrow, feature }: { eyebrow: string; feature: { title: string; text: string } }) => <div className="mb-5"><p className="mb-1 font-display text-xs font-semibold uppercase tracking-widest text-primary">{eyebrow}</p><h3 className="font-display text-2xl font-semibold leading-tight">{feature.title}</h3><p className="mt-1.5 text-sm text-muted-foreground">{feature.text}</p></div>

/** C: bento grid of feature tiles under a centred headline. */
export function WelcomeC() {
  return (
    <div id="top" className="flex flex-1 flex-col">
      <LandingNav />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6">
        <section className="flex flex-col items-center gap-5 pb-10 pt-12 text-center sm:pb-14 sm:pt-20">
          <h1 className="max-w-4xl font-display text-5xl font-bold uppercase leading-[0.95] sm:text-7xl">Every frag, <span className="text-primary">every friend</span>, one Squad.</h1>
          <p className="max-w-2xl text-lg text-muted-foreground">A private Valorant stats page for your friend group. Standing, Awards, Records, Match detail and Compare, all from the Matches you play together.</p>
          <HeroCtas className="justify-center" />
        </section>
        <section id="features" className="grid scroll-mt-28 gap-4 lg:grid-cols-6">
          <div className={cn(tile, "lg:col-span-4")}><TileText eyebrow="Squad Standing" feature={features.standing} /><HomeShot /></div>
          <div className={cn(tile, "flex flex-col justify-between bg-gradient-to-br from-primary/15 to-card lg:col-span-2")}>
            <div><Lock className="mb-4 size-8 text-primary" aria-hidden /><h3 className="font-display text-2xl font-semibold">Private by design</h3><p className="mt-1.5 text-sm text-muted-foreground">Only Members of a Squad see its stats. No public profile, no global ladder.</p></div>
            <div className="mt-8"><Swords className="mb-4 size-8 text-primary" aria-hidden /><h3 className="font-display text-2xl font-semibold">Built from real Matches</h3><p className="mt-1.5 text-sm text-muted-foreground">Data via HenrikDev. Players are tracked by Riot ID once a Squad Owner adds them.</p></div>
          </div>
          <div className={cn(tile, "lg:col-span-3")}><TileText eyebrow="Awards and Records" feature={features.awards} /><AwardsShot /></div>
          <div className={cn(tile, "lg:col-span-3")}><TileText eyebrow="Compare" feature={features.compare} /><CompareShot /></div>
          <div className={cn(tile, "lg:col-span-6")}>
            <div className="grid items-center gap-6 lg:grid-cols-2"><TileText eyebrow="Match detail" feature={features.match} /><MatchShot /></div>
          </div>
        </section>
        <section id="how" className="scroll-mt-28 py-16 sm:py-24"><SectionTitle eyebrow="How it works" className="mb-6">Three steps. One honest catch.</SectionTitle><Steps /><CreatorNote /></section>
        <section id="faq" className="scroll-mt-28 pb-16"><SectionTitle eyebrow="FAQ" className="mb-6">Good to know</SectionTitle><div className="grid gap-4 md:grid-cols-2">{faqs.map((faq) => <div key={faq.question} className={tile}><h3 className="font-medium">{faq.question}</h3><p className="mt-1.5 text-sm text-muted-foreground">{faq.answer}</p></div>)}</div></section>
      </main>
      <FinalCta />
    </div>
  )
}
