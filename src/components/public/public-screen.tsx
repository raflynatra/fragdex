import type { ReactNode } from "react"
import { cn } from "cn"
import { agentUrl, mapSplashUrl } from "@/app/landing-shots"

/** The landing hero's backdrop: teal glow, masked agent portraits (Jett dimmed on a phone, Reyna from sm up) and a dark overlay. `withMap` swaps the portraits for a faded map splash (invite screens). Place it in a `relative overflow-hidden` parent. */
export function PublicBackdrop({ withMap = false }: { withMap?: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 h-[34rem]" aria-hidden>
      {withMap ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={mapSplashUrl("Abyss")} alt="" width={1920} height={1080} className="absolute inset-0 size-full object-cover opacity-20 sm:opacity-30 [mask-image:linear-gradient(to_bottom,black_30%,transparent)]" />
      ) : (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={agentUrl("Jett", "fullportrait")} alt="" width={1024} height={1024} className="absolute -right-24 top-0 h-[32rem] w-auto max-w-none opacity-30 [mask-image:linear-gradient(to_left,black_35%,transparent)] sm:-right-10 sm:opacity-60 lg:right-[2%]" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={agentUrl("Reyna", "fullportrait")} alt="" width={1024} height={1024} className="absolute -left-24 top-0 hidden h-[32rem] w-auto max-w-none opacity-60 [mask-image:linear-gradient(to_right,black_35%,transparent)] sm:block lg:left-[2%]" />
        </>
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-background/50 via-background/30 to-background" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,color-mix(in_oklab,var(--primary)_28%,transparent),transparent_65%)]" />
    </div>
  )
}

/** Sign-in, Squad picker and invite: the backdrop plus one centred blurred rounded-2xl card with an uppercase display title. Names inside `title` keep their own case (wrap them in `normal-case`). */
export function PublicScreen({ eyebrow, title, lead, isDanger, withMap, isWide, children }: { eyebrow: string; title: ReactNode; lead?: ReactNode; isDanger?: boolean; withMap?: boolean; isWide?: boolean; children?: ReactNode }) {
  return (
    <main className="relative flex flex-1 flex-col items-center justify-center overflow-hidden px-4 py-12 sm:py-20">
      <PublicBackdrop withMap={withMap} />
      <section className={cn("relative flex w-full flex-col gap-6 rounded-2xl border border-border bg-card/85 p-6 shadow-2xl shadow-black/50 backdrop-blur sm:p-8", isWide ? "max-w-xl" : "max-w-md")}>
        <header className="flex flex-col items-center gap-3 text-center">
          <p className="rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">{eyebrow}</p>
          <h1 className={cn("max-w-full break-words font-display text-4xl font-bold uppercase leading-[0.95] tracking-wider sm:text-5xl", isDanger && "text-destructive")}>{title}</h1>
          {lead && <p className="text-sm text-muted-foreground sm:text-base">{lead}</p>}
        </header>
        {children}
      </section>
    </main>
  )
}
