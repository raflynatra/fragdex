"use client"

import { Fragment, useSyncExternalStore, type ReactNode } from "react"
import { ChevronRight } from "lucide-react"
import { cn } from "cn"

/** Table pattern B (#192) as the owner amended it: priority columns plus an expand below lg, plain rows with every column and no expand from lg. 1 = always, 2 = from sm, 3 = from lg. */
export type Column<Row> = { key: string; label: string; priority: 1 | 2 | 3; width?: string; cell: (row: Row) => ReactNode }

const blockVisibility = { 1: "", 2: "hidden sm:block", 3: "hidden lg:block" } as const
const hiddenOnlyBelow = { 1: "hidden", 2: "sm:hidden", 3: "lg:hidden" } as const

const desktopQuery = "(min-width: 1024px)"
const subscribe = (onChange: () => void) => {
  const mediaQuery = window.matchMedia(desktopQuery)
  mediaQuery.addEventListener("change", onChange)
  return () => mediaQuery.removeEventListener("change", onChange)
}
const isDesktop = () => window.matchMedia(desktopQuery).matches

/** Cells with controls sit inside a `<summary>`; this keeps their clicks from toggling the expand. */
export const NoToggle = ({ children, className }: { children: ReactNode; className?: string }) => (
  <span className={className} onClick={(event) => event.preventDefault()}>{children}</span>
)

export function PriorityTable<Row>({ label, columns, rows, rowKey }: { label: string; columns: Column<Row>[]; rows: Row[]; rowKey: (row: Row) => string }) {
  const isLarge = useSyncExternalStore(subscribe, isDesktop, () => false)
  const [primary, ...rest] = columns
  const hidden = rest.filter((column) => column.priority > 1)
  return (
    <div role="table" aria-label={label} className="rounded-lg border border-border bg-card text-sm tabular-nums">
      <div role="row" className="flex items-center gap-3 px-3 py-2.5 text-xs uppercase tracking-wide text-muted-foreground">
        <span role="columnheader" className="min-w-0 flex-1">{primary.label}</span>
        {rest.map((column) => <span key={column.key} role="columnheader" className={cn("shrink-0", column.width ?? "w-16", blockVisibility[column.priority])}>{column.label}</span>)}
        <span aria-hidden className="w-4 shrink-0 lg:hidden" />
      </div>
      {rows.map((row) => isLarge ? (
        <div key={rowKey(row)} role="row" className="flex items-center gap-3 border-t border-border px-3 py-2">
          <span role="cell" className="min-w-0 flex-1">{primary.cell(row)}</span>
          {rest.map((column) => <span key={column.key} role="cell" className={cn("shrink-0", column.width ?? "w-16")}>{column.cell(row)}</span>)}
        </div>
      ) : (
        <details key={rowKey(row)} role="row" className="group border-t border-border">
          <summary className="flex cursor-pointer list-none items-center gap-3 px-3 py-2 outline-none marker:hidden focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
            <span role="cell" className="min-w-0 flex-1">{primary.cell(row)}</span>
            {rest.map((column) => <span key={column.key} role="cell" className={cn("shrink-0", column.width ?? "w-16", blockVisibility[column.priority])}>{column.cell(row)}</span>)}
            <ChevronRight aria-hidden className={cn("size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90", hidden.every((column) => column.priority === 3) ? "" : hidden.every((column) => column.priority === 2) ? "sm:invisible" : "")} />
          </summary>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-dashed border-border bg-muted/20 px-3 py-2.5 sm:grid-cols-3">
            {hidden.map((column) => (
              <Fragment key={column.key}>
                <div className={hiddenOnlyBelow[column.priority]}>
                  <dt className="text-xs uppercase tracking-wide text-muted-foreground">{column.label}</dt>
                  <dd>{column.cell(row)}</dd>
                </div>
              </Fragment>
            ))}
          </dl>
        </details>
      ))}
    </div>
  )
}
