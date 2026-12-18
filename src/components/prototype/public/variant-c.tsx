import Link from "next/link"
import { ChevronRight } from "lucide-react"
import { cn } from "cn"
import { RoleBadge } from "@/components/prototype/shell/parts"
import { RiotIdChips, SignInError } from "./parts"
import type { Screen } from "./screen"

/** C: editorial. No card: a left-aligned oversized title with a teal rule, facts as one inline line, Squads as a ruled list. Reads like the page headings inside a Squad. */
export function PublicC({ screen }: { screen: Screen }) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-6 px-4 py-10 sm:px-6 sm:py-20">
      <header className="flex flex-col gap-3">
        <p className="flex items-center gap-3 text-xs font-medium uppercase tracking-widest text-muted-foreground"><span className="h-0.5 w-8 bg-primary" aria-hidden />{screen.eyebrow}</p>
        <h1 className={cn("font-display text-4xl font-bold uppercase leading-none tracking-wide sm:text-6xl", screen.isDanger && "text-destructive")}>{screen.title}</h1>
        {screen.lead && <p className="max-w-xl text-base text-muted-foreground">{screen.lead}</p>}
      </header>
      <SignInError code={screen.errorCode ?? null} />
      {screen.facts && (
        <dl className="flex flex-wrap gap-x-8 gap-y-2 border-y border-border py-3">
          {screen.facts.map((fact) => (
            <div key={fact.label} className="flex min-w-0 items-baseline gap-2">
              <dd className="truncate font-mono text-lg font-semibold">{fact.value}</dd>
              <dt className="text-sm text-muted-foreground">{fact.label}</dt>
            </div>
          ))}
        </dl>
      )}
      {screen.chips && <RiotIdChips riotIds={screen.chips} />}
      {screen.squads && (
        <ul className="flex flex-col border-t border-border">
          {screen.squads.map((squad) => (
            <li key={squad.href} className="border-b border-border">
              <Link href={squad.href} className="group flex min-h-16 items-center gap-3 outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring">
                <span className="min-w-0 flex-1 truncate font-display text-2xl font-semibold">{squad.name}{squad.isSample && <span className="font-sans text-xs font-normal text-muted-foreground"> (sample)</span>}</span>
                <RoleBadge role={squad.role} />
                <ChevronRight className="size-5 text-muted-foreground group-hover:text-primary" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {screen.actions && <div className="w-full max-w-sm">{screen.actions}</div>}
      {screen.footnote && <p className="max-w-md text-xs text-muted-foreground">{screen.footnote}</p>}
    </main>
  )
}
