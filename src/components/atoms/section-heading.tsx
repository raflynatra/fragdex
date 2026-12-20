import Link from "next/link"
import { cn } from "cn"

/** The one page and section heading: display font, uppercase, optional "action →" link. `as` picks the element (h1 is larger). */
export function SectionHeading({ as: Tag = "h2", id, className, action, children }: { as?: "h1" | "h2" | "h3"; id?: string; className?: string; action?: { label: string; href: string }; children: React.ReactNode }) {
  const heading = <Tag id={id} className={cn("font-display font-semibold uppercase tracking-wider", Tag === "h1" ? "text-2xl" : "text-lg", className)}>{children}</Tag>
  if (!action) return heading
  return (
    <div className="flex items-baseline justify-between gap-4">
      {heading}
      <Link href={action.href} className="inline-flex shrink-0 items-center rounded-md text-sm max-md:min-h-11 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">{action.label} →</Link>
    </div>
  )
}
