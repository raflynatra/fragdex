import Link from "next/link"
import { cn } from "cn"
import { AccountMenu, RoleBadge } from "@/components/prototype/shell/parts"
import type { ShellData } from "@/components/prototype/shell/shell-data"
import { RiotIdChips, SignInError } from "./parts"
import type { PublicPageKey } from "./data"
import type { Screen } from "./screen"
import { agentUrl, mapSplashUrl } from "./welcome-shots"

/** D: matches landing A and the design system. Uppercase Barlow titles, teal glow, valorant-api art masked behind a rounded-2xl card. */

const label = "text-[11px] font-medium uppercase tracking-wider text-muted-foreground"

export function PublicDNav({ shell }: { shell: ShellData | null }) {
  return (
    <header className="sticky top-7 z-30 border-b border-border bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-4 sm:px-6">
        <Link href="/prototype/public?v=d" className="rounded-md font-display text-xl font-bold tracking-wider outline-none focus-visible:ring-2 focus-visible:ring-ring">FRAGDEX</Link>
        <div className="ml-auto">{shell ? <AccountMenu data={shell} /> : null}</div>
      </div>
    </header>
  )
}

/** Same backdrop language as landing A's hero. Invite pages swap the portraits for a faded map splash. */
function Backdrop({ withMap }: { withMap: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      {withMap ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={mapSplashUrl("Abyss")} alt="" width={1920} height={1080} className="absolute inset-0 size-full object-cover opacity-20 sm:opacity-30 [mask-image:linear-gradient(to_bottom,black_30%,transparent)]" />
      ) : (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={agentUrl("Jett", "fullportrait")} alt="" width={1024} height={1024} className="absolute -right-28 top-0 h-[32rem] w-auto max-w-none opacity-20 [mask-image:linear-gradient(to_left,black_35%,transparent)] sm:-right-10 sm:opacity-50 lg:right-[4%]" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={agentUrl("Reyna", "fullportrait")} alt="" width={1024} height={1024} className="absolute -left-24 top-0 hidden h-[32rem] w-auto max-w-none opacity-50 [mask-image:linear-gradient(to_right,black_35%,transparent)] sm:block lg:left-[4%]" />
        </>
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-background/50 via-background/40 to-background" />
      <div className="absolute inset-x-0 top-0 h-[34rem] bg-[radial-gradient(ellipse_at_top,color-mix(in_oklab,var(--primary)_28%,transparent),transparent_65%)]" />
    </div>
  )
}

export function PublicD({ screen, page }: { screen: Screen; page: PublicPageKey }) {
  const isPicker = !!screen.squads
  return (
    <main className="relative flex flex-1 flex-col items-center justify-center overflow-hidden px-4 py-12 sm:py-20">
      <Backdrop withMap={page === "invite"} />
      <section className={cn("relative flex w-full flex-col gap-6 rounded-2xl border border-border bg-card/85 p-6 shadow-2xl shadow-black/50 backdrop-blur sm:p-8", isPicker ? "max-w-xl" : "max-w-md")}>
        <header className="flex flex-col items-center gap-3 text-center">
          <p className="rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">{screen.eyebrow}</p>
          <h1 className={cn("font-display text-4xl font-bold uppercase leading-[0.95] tracking-wider sm:text-5xl", screen.isDanger && "text-destructive")}>{screen.title}</h1>
          {screen.lead && <p className="text-sm text-muted-foreground sm:text-base">{screen.lead}</p>}
        </header>
        <SignInError code={screen.errorCode ?? null} />
        {screen.facts && (
          <dl className="grid grid-cols-3 divide-x divide-border rounded-xl border border-border bg-background/50 text-center">
            {screen.facts.map((fact) => (
              <div key={fact.label} className="min-w-0 px-2 py-3">
                <dd className="truncate font-display text-xl font-semibold">{fact.value}</dd>
                <dt className={label}>{fact.label}</dt>
              </div>
            ))}
          </dl>
        )}
        {screen.chips && <RiotIdChips riotIds={screen.chips} className="justify-center" />}
        {screen.squads && (
          <ul className="flex flex-col gap-2">
            {screen.squads.map((squad) => (
              <li key={squad.href}>
                <Link href={squad.href} className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-border bg-background/50 px-4 outline-none hover:border-primary/50 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="min-w-0 truncate font-display text-xl font-semibold uppercase tracking-wider">{squad.name}{squad.isSample && <span className="font-sans text-xs font-normal normal-case tracking-normal text-muted-foreground"> (sample)</span>}</span>
                  <RoleBadge role={squad.role} />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {screen.actions}
        {screen.footnote && <p className="text-center text-xs text-muted-foreground">{screen.footnote}</p>}
      </section>
    </main>
  )
}
