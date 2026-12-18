import Link from "next/link"
import { cn } from "cn"
import { RoleBadge } from "@/components/prototype/shell/parts"
import { RiotIdChips, SignInError } from "./parts"
import type { Screen } from "./screen"

/** A: centred card. Brand above a single bordered card on every page; the shared look is "one narrow column, nothing else". */
export function PublicA({ screen }: { screen: Screen }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-10 sm:py-16">
      <section className="flex flex-col gap-5 rounded-xl border border-border bg-card p-5 sm:p-7">
        <header className="flex flex-col gap-1.5 text-center">
          <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">{screen.eyebrow}</p>
          <h1 className={cn("font-display text-3xl font-semibold leading-tight", screen.isDanger && "text-destructive")}>{screen.title}</h1>
          {screen.lead && <p className="text-sm text-muted-foreground">{screen.lead}</p>}
        </header>
        <SignInError code={screen.errorCode ?? null} />
        {screen.facts && (
          <dl className="grid grid-cols-3 divide-x divide-border rounded-lg border border-border bg-muted/30 text-center">
            {screen.facts.map((fact) => (
              <div key={fact.label} className="min-w-0 px-2 py-2.5">
                <dd className="truncate text-base font-semibold">{fact.value}</dd>
                <dt className="text-xs text-muted-foreground">{fact.label}</dt>
              </div>
            ))}
          </dl>
        )}
        {screen.chips && <RiotIdChips riotIds={screen.chips} className="justify-center" />}
        {screen.squads && (
          <ul className="flex flex-col gap-2">
            {screen.squads.map((squad) => (
              <li key={squad.href}>
                <Link href={squad.href} className="flex min-h-12 items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 px-4 outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="min-w-0 truncate font-display text-lg font-semibold">{squad.name}{squad.isSample && <span className="font-sans text-xs font-normal text-muted-foreground"> (sample)</span>}</span>
                  <RoleBadge role={squad.role} />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {screen.actions}
      </section>
      {screen.footnote && <p className="text-center text-xs text-muted-foreground">{screen.footnote}</p>}
    </main>
  )
}
