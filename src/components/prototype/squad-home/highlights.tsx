import Link from "next/link"
import { cn } from "cn"
import type { HomeData } from "./home-data"

/** Highlights with who, how much and over which window (audit Home 5); "Winner" is shown as "Best Win%". */
export function HighlightTiles({ data, className }: { data: HomeData; className?: string }) {
  if (data.highlights.length === 0) return null
  return (
    <section aria-label="Highlights" className={cn("-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0", className)}>
      {data.highlights.map((highlight) => (
        <Link key={highlight.key} href={highlight.holderHref ?? "#"} className="min-w-64 flex-1 snap-start rounded-lg border border-border bg-card p-4 hover:bg-muted/40 sm:min-w-0">
          <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-400"><highlight.icon aria-hidden className="size-4" />{highlight.name}</span>
          <span className="mt-1 block truncate font-display text-xl font-semibold">{highlight.holders.join(", ")}</span>
          <span className="block text-sm text-muted-foreground"><span className="font-mono text-foreground">{highlight.value}</span> {highlight.stat} · {data.windowLabel}</span>
        </Link>
      ))}
    </section>
  )
}
