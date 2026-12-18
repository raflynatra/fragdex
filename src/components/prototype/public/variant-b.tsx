import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { cn } from "cn"
import { RoleBadge } from "@/components/prototype/shell/parts"
import { RiotIdChips, SignInError } from "./parts"
import type { Screen } from "./screen"

const sampleStats = [{ label: "Squad Standing", value: "#2 of 8" }, { label: "Win rate", value: "54%" }, { label: "ACS", value: "231" }]

/** B: split panel. From lg a brand panel (what Fragdex is, with labelled sample numbers) sits left of the task; below lg the panel shrinks to a tagline strip. */
export function PublicB({ screen }: { screen: Screen }) {
  return (
    <main className="grid flex-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="flex flex-col justify-center gap-5 border-b border-border bg-card px-4 py-6 sm:px-8 lg:border-b-0 lg:border-r lg:px-14 lg:py-16">
        <p className="font-display text-2xl font-semibold leading-tight sm:text-3xl lg:text-5xl">Your Squad&apos;s Valorant stats, <span className="text-primary">for your Squad only.</span></p>
        <ul className="hidden gap-3 sm:grid sm:grid-cols-3 lg:max-w-md" aria-label="Sample stats">
          {sampleStats.map((stat) => (
            <li key={stat.label} className="rounded-lg border border-border bg-background px-3 py-2.5">
              <p className="font-mono text-lg font-semibold">{stat.value}</p>
              <p className="text-xs text-muted-foreground">{stat.label}</p>
            </li>
          ))}
        </ul>
        <p className="hidden text-xs text-muted-foreground sm:block">Sample numbers, not real data.</p>
      </aside>
      <section className="flex flex-col justify-center px-4 py-8 sm:px-8 lg:px-14 lg:py-16">
        <div className="flex w-full max-w-md flex-col gap-5">
          <header className="flex flex-col gap-1.5">
            <p className="text-xs font-medium uppercase tracking-widest text-primary">{screen.eyebrow}</p>
            <h1 className={cn("font-display text-3xl font-semibold leading-tight", screen.isDanger && "text-destructive")}>{screen.title}</h1>
            {screen.lead && <p className="text-sm text-muted-foreground">{screen.lead}</p>}
          </header>
          <SignInError code={screen.errorCode ?? null} />
          {screen.facts && (
            <dl className="flex flex-col divide-y divide-border rounded-lg border border-border">
              {screen.facts.map((fact) => (
                <div key={fact.label} className="flex items-baseline justify-between gap-4 px-3 py-2 text-sm">
                  <dt className="text-muted-foreground">{fact.label}</dt>
                  <dd className="min-w-0 truncate font-medium">{fact.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {screen.chips && <RiotIdChips riotIds={screen.chips} />}
          {screen.squads && (
            <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
              {screen.squads.map((squad) => (
                <li key={squad.href}>
                  <Link href={squad.href} className="group flex min-h-14 items-center gap-3 px-4 outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                    <span className="min-w-0 flex-1 truncate font-display text-lg font-semibold">{squad.name}{squad.isSample && <span className="font-sans text-xs font-normal text-muted-foreground"> (sample)</span>}</span>
                    <RoleBadge role={squad.role} />
                    <ArrowRight className="size-4 text-muted-foreground group-hover:text-primary" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {screen.actions}
          {screen.footnote && <p className="text-xs text-muted-foreground">{screen.footnote}</p>}
        </div>
      </section>
    </main>
  )
}
