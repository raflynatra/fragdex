"use client"

import { useId, useState, type ReactNode } from "react"
import { ChevronRight } from "lucide-react"
import { cn } from "cn"

/**
 * One row of the table pattern. `summary` is the row's visible cells; below lg a chevron button (keyboard-reachable, `aria-expanded`)
 * reveals `panel`, the labelled list of the columns that don't fit. `expandVisibility` (e.g. "lg:hidden") hides the button and the panel
 * from the width where every column shows, so wide screens get plain rows. With no `panel` the row has no expander at all.
 */
export function ExpandRow({ label, summary, panel, expandVisibility, className, summaryClassName, isTracked }: {
  label: string
  summary: ReactNode
  panel: ReactNode | null
  expandVisibility: string
  className?: string
  summaryClassName?: string
  /** Marks a tracked player's row (`data-tracked`). */
  isTracked?: boolean
}) {
  const [isOpen, setIsOpen] = useState(false)
  const panelId = useId()
  return (
    <div role="row" className={className} data-tracked={isTracked}>
      <div className={cn("flex items-center gap-2 sm:gap-3", summaryClassName ?? "px-3 py-2")}>
        {summary}
        {panel && (
          <div role="cell" className={cn("relative z-10 shrink-0", expandVisibility)}>
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={isOpen ? panelId : undefined}
              aria-label={`Show more stats for ${label}`}
              onClick={() => setIsOpen((wasOpen) => !wasOpen)}
              className="-my-2 -mr-2 flex size-11 items-center justify-center rounded-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ChevronRight aria-hidden className={cn("size-4 transition-transform", isOpen && "rotate-90")} />
            </button>
          </div>
        )}
      </div>
      {panel && isOpen && (
        <div id={panelId} role="cell" className={cn("border-t border-dashed border-border bg-muted/20 px-3 py-2.5", expandVisibility)}>
          {panel}
        </div>
      )}
    </div>
  )
}

/** The labelled list inside an expanded row. Numbers (`isNumeric`) are mono, text is Inter. Each item carries the class that hides it at widths where its column already shows in the row. */
export function PanelList({ heading, items }: { heading?: ReactNode; items: { key: string; label: string; value: ReactNode; isNumeric?: boolean; className?: string }[] }) {
  return (
    <>
      {heading && <p className="mb-2 break-all font-display text-base font-semibold">{heading}</p>}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
        {items.map((item) => (
          <div key={item.key} className={cn("min-w-0", item.className)}>
            <dt className="text-[11px] uppercase tracking-wider text-muted-foreground">{item.label}</dt>
            <dd className={cn("text-sm", item.isNumeric && "font-mono")}>{item.value}</dd>
          </div>
        ))}
      </dl>
    </>
  )
}
