import type { ReactNode } from "react"
import Link from "next/link"
import { Eye, Lock, MailCheck, ShieldCheck, Users } from "lucide-react"
import { cn } from "cn"
import { buttonVariants } from "@/components/ui/button"
import { SignInButtons } from "./(site)/sign-in/sign-in-buttons"
import { agentUrl, AwardsShot, CompareShot, HomeShot, mapSplashUrl, MatchShot } from "./landing-shots"

/** Signed-out landing at `/` (winner A). Reads no user or Squad data: every number and name is labelled sample data. */

const features = {
  match: { title: "Every Match, round by round", text: "Open any Match your Squad played together: the scoreboard, who opened the rounds, and how the economy went." },
  awards: { title: "Awards and Records, on the wall", text: "Whoever leads a stat holds its Award until someone takes it. Records keep the best single Match and the best day, linked to the Match it happened in." },
  compare: { title: "Settle it side by side", text: "Put up to four players next to each other. The leader of each stat lights up in teal; players with few Matches are marked thin and never take the lead." },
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

const sectionClassName = "mx-auto w-full max-w-7xl px-4 sm:px-6"

function LandingNav() {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur">
      <div className={cn(sectionClassName, "flex h-14 items-center gap-6")}>
        <a href="#top" className="flex items-center rounded-md font-display text-xl font-bold tracking-wider outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:min-h-11">FRAGDEX</a>
        <nav aria-label="Sections" className="hidden gap-5 text-sm text-muted-foreground md:flex">
          {navLinks.map((navLink) => <a key={navLink.href} href={navLink.href} className="rounded-md outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">{navLink.label}</a>)}
        </nav>
        <Link href="/sign-in" className={buttonVariants({ size: "sm", className: "ml-auto max-md:h-11 max-md:px-4 max-md:text-sm" })}>Sign in</Link>
      </div>
    </header>
  )
}

function SectionTitle({ id, eyebrow, children, className }: { id?: string; eyebrow: string; children: ReactNode; className?: string }) {
  return (
    <div id={id} className={cn("scroll-mt-20", className)}>
      <p className="mb-2 font-display text-xs font-semibold uppercase tracking-widest text-primary">{eyebrow}</p>
      <h2 className="font-display text-3xl font-bold uppercase leading-tight sm:text-4xl">{children}</h2>
    </div>
  )
}

function Faq() {
  return (
    <div className="divide-y divide-border rounded-xl border border-border bg-card">
      {faqs.map((faq) => (
        <details key={faq.question} className="group px-5 py-4">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 rounded-md font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {faq.question}
            <span aria-hidden className="text-primary transition-transform group-open:rotate-45">+</span>
          </summary>
          <p className="mt-2 text-sm text-muted-foreground">{faq.answer}</p>
        </details>
      ))}
    </div>
  )
}

export function Landing() {
  return (
    <div id="top" className="flex flex-1 flex-col">
      <LandingNav />
      <main className="flex-1">
        <section className="relative overflow-hidden pt-14 sm:pt-24">
          {/* Decorative portraits: Jett stays on a phone but dimmed, Reyna only from sm up. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={agentUrl("Jett", "fullportrait")} alt="" width={1024} height={1024} className="pointer-events-none absolute -right-24 top-0 h-[32rem] w-auto max-w-none opacity-30 [mask-image:linear-gradient(to_left,black_35%,transparent)] sm:-right-10 sm:opacity-60 lg:right-[2%]" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={agentUrl("Reyna", "fullportrait")} alt="" width={1024} height={1024} className="pointer-events-none absolute -left-24 top-0 hidden h-[32rem] w-auto max-w-none opacity-60 [mask-image:linear-gradient(to_right,black_35%,transparent)] sm:block lg:left-[2%]" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[34rem] bg-gradient-to-b from-background/50 via-background/30 to-background" aria-hidden />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[34rem] bg-[radial-gradient(ellipse_at_top,color-mix(in_oklab,var(--primary)_28%,transparent),transparent_65%)]" aria-hidden />
          <div className={cn(sectionClassName, "relative flex flex-col items-center gap-6 text-center")}>
            <p className="rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">Valorant stats for your friend group</p>
            <h1 className="max-w-4xl font-display text-5xl font-bold uppercase leading-[0.95] sm:text-7xl lg:text-8xl">Who&apos;s <span className="text-primary">carrying</span> your Squad?</h1>
            <p className="max-w-2xl text-base text-muted-foreground sm:text-lg">Fragdex tracks the Matches your friends play together: Standing, Awards, Records and head-to-head. Private to your Squad, no global ladder.</p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link href="/sign-in" className={buttonVariants({ className: "h-11 px-5 text-base" })}>Sign in</Link>
              <a href="#how" className={buttonVariants({ variant: "outline", className: "h-11 px-5 text-base" })}>See how it works</a>
            </div>
          </div>
          <div className={cn(sectionClassName, "relative mt-12 [perspective:1800px] sm:mt-16")}>
            <div className="mx-auto max-w-5xl origin-top md:[transform:rotateX(14deg)_rotateZ(-1.5deg)]"><HomeShot /></div>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-background to-transparent" aria-hidden />
          </div>
        </section>

        <section id="features" className={cn(sectionClassName, "flex scroll-mt-20 flex-col gap-20 py-20")}>
          {[{ feature: features.match, eyebrow: "Match detail", shot: <MatchShot className="w-full max-w-3xl" /> }, { feature: features.awards, eyebrow: "Awards and Records", shot: <AwardsShot className="w-full max-w-3xl" /> }].map((row) => (
            <div key={row.eyebrow} className="flex flex-col items-center gap-8 text-center">
              <div className="max-w-2xl"><SectionTitle eyebrow={row.eyebrow}>{row.feature.title}</SectionTitle><p className="mt-3 text-muted-foreground">{row.feature.text}</p></div>
              {row.shot}
            </div>
          ))}
          <div className="grid items-center gap-8 md:grid-cols-2">
            <CompareShot />
            <div><SectionTitle eyebrow="Compare">{features.compare.title}</SectionTitle><p className="mt-3 text-muted-foreground">{features.compare.text}</p></div>
          </div>
        </section>

        <section className={cn(sectionClassName, "pb-20")}>
          <SectionTitle id="how" eyebrow="How it works" className="mb-6 text-center">Three steps in</SectionTitle>
          <ol className="grid gap-4 md:grid-cols-3">
            {steps.map((step, stepIndex) => (
              <li key={step.title} className="rounded-xl border border-border bg-card p-5">
                <div className="mb-3 flex items-center gap-3"><span className="grid size-9 place-items-center rounded-full bg-primary/15 font-mono text-sm text-primary">{stepIndex + 1}</span><step.icon className="size-5 text-muted-foreground" aria-hidden /></div>
                <h3 className="font-display text-xl font-semibold">{step.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{step.text}</p>
              </li>
            ))}
          </ol>
          <p className="mt-4 flex items-start gap-2 rounded-lg border border-dashed border-border px-4 py-3 text-sm text-muted-foreground"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />Squads are created by approved Creators only. No Creator in your group yet? You can&apos;t join or create a Squad until a friend sends you an Invite Link.</p>
        </section>

        <section id="faq" className={cn(sectionClassName, "scroll-mt-20 pb-20")}>
          <SectionTitle eyebrow="FAQ" className="mb-6 text-center">Good to know</SectionTitle>
          <div className="mx-auto max-w-3xl"><Faq /></div>
        </section>
      </main>

      <section id="join" aria-labelledby="join-heading" className="relative scroll-mt-14 overflow-hidden border-t border-border bg-gradient-to-b from-primary/10 to-transparent py-16 sm:py-24">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={mapSplashUrl("Lotus")} alt="" width={1920} height={1080} loading="lazy" className="absolute inset-0 size-full object-cover opacity-25" />
        <div className="absolute inset-0 bg-gradient-to-b from-background via-background/60 to-background" aria-hidden />
        <div className={cn(sectionClassName, "relative flex flex-col items-center gap-5 text-center")}>
          <h2 id="join-heading" className="max-w-3xl font-display text-4xl font-bold uppercase leading-tight sm:text-5xl">Ready to see who&apos;s carrying?</h2>
          <p className="text-muted-foreground">Sign in, open a friend&apos;s Invite Link, and your Squad&apos;s stats are waiting.</p>
          <div className="w-full max-w-sm"><SignInButtons next="/" errorCode={null} /></div>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Lock className="size-3.5" aria-hidden />Private to your Squad. Match data via HenrikDev.</p>
        </div>
      </section>
    </div>
  )
}
