import { Fragment, type ReactNode } from "react"
import { ChevronRight } from "lucide-react"
import { cn } from "cn"

/** Priority 1 = always shown; 2 = from sm (cards: always); 3 = from lg. Columns left out of a pattern at a width are reachable (expand / card). */
export type Column<Row> = { key: string; label: string; priority: 1 | 2 | 3; align?: "right"; width?: string; cell: (row: Row) => ReactNode }
export type RowGroup = { key: string; label: string; summary?: ReactNode }
export type TablePattern = "scroll" | "priority" | "cards"

export interface DataTableProps<Row> {
  label: string
  columns: Column<Row>[]
  rows: Row[]
  rowKey: (row: Row) => string
  groupOf?: (row: Row) => RowGroup
}

const blockVisibility = { 1: "", 2: "hidden sm:block", 3: "hidden lg:block" } as const
const hiddenOnlyBelow = { 1: "hidden", 2: "sm:hidden", 3: "lg:hidden" } as const

function GroupHeading({ group, as: Tag = "div", className }: { group: RowGroup; as?: "div" | "h3"; className?: string }) {
  return (
    <Tag className={cn("flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-sm", className)}>
      <span className="font-display text-base font-bold uppercase tracking-wider">{group.label}</span>
      {group.summary}
    </Tag>
  )
}

/** Run `render` per row, calling `onGroup` first whenever the row's group differs from the previous one. */
function withGroups<Row>(rows: Row[], rowKey: (row: Row) => string, groupOf: DataTableProps<Row>["groupOf"], onGroup: (group: RowGroup) => ReactNode, render: (row: Row) => ReactNode) {
  let previousKey: string | null = null
  return rows.map((row) => {
    const group = groupOf?.(row)
    const heading = group && group.key !== previousKey ? onGroup(group) : null
    previousKey = group?.key ?? null
    return <Fragment key={rowKey(row)}>{heading}{render(row)}</Fragment>
  })
}

/** Pattern A: the full table scrolls sideways inside a card; the first column sticks and a fade on the right edge says there is more. */
function ScrollTable<Row>({ label, columns, rows, rowKey, groupOf }: DataTableProps<Row>) {
  return (
    <div className="relative rounded-lg border border-border bg-card">
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={`${label} (scrolls sideways)`}>
        <table className="w-full min-w-[44rem] text-sm tabular-nums">
          <caption className="sr-only">{label}</caption>
          <thead className="text-xs uppercase tracking-wide text-muted-foreground">
            <tr>{columns.map((column, columnIndex) => (
              <th key={column.key} scope="col" className={cn("whitespace-nowrap px-3 py-2.5 font-medium", column.align === "right" ? "text-right" : "text-left", columnIndex === 0 && "sticky left-0 z-10 bg-card")}>{column.label}</th>
            ))}</tr>
          </thead>
          <tbody>
            {withGroups(rows, rowKey, groupOf,
              (group) => <tr key={`g-${group.key}`} className="border-t border-border bg-muted/40"><th scope="colgroup" colSpan={columns.length} className="sticky left-0 px-3 py-2 text-left font-normal"><GroupHeading group={group} /></th></tr>,
              (row) => (
                <tr key={rowKey(row)} className="border-t border-border">
                  {columns.map((column, columnIndex) => (
                    <td key={column.key} className={cn("whitespace-nowrap px-3 py-2", column.align === "right" && "text-right", columnIndex === 0 && "sticky left-0 z-10 bg-card shadow-[1px_0_0_var(--border)]")}>{column.cell(row)}</td>
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-8 rounded-r-lg bg-gradient-to-l from-card to-transparent lg:hidden" />
    </div>
  )
}

/** Pattern B: each row shows its priority columns for the width; a native `<details>` expands the rest as a label/value list. Nothing scrolls sideways. */
function PriorityTable<Row>({ label, columns, rows, rowKey, groupOf }: DataTableProps<Row>) {
  const [primary, ...rest] = columns
  return (
    <div role="table" aria-label={label} className="rounded-lg border border-border bg-card text-sm tabular-nums">
      <div role="row" className="flex items-center gap-3 px-3 py-2.5 text-xs uppercase tracking-wide text-muted-foreground">
        <span role="columnheader" className="min-w-0 flex-1">{primary.label}</span>
        {rest.map((column) => <span key={column.key} role="columnheader" className={cn("shrink-0 text-right", column.width ?? "w-16", blockVisibility[column.priority])}>{column.label}</span>)}
        <span aria-hidden className="w-4 shrink-0 lg:hidden" />
      </div>
      {withGroups(rows, rowKey, groupOf,
        (group) => <div key={`g-${group.key}`} role="row" className="border-t border-border bg-muted/40 px-3 py-2"><GroupHeading group={group} /></div>,
        (row) => {
          const hidden = rest.filter((column) => column.priority > 1)
          return (
            <details key={rowKey(row)} role="row" className="group border-t border-border">
              <summary className="flex cursor-pointer lg:pointer-events-none lg:cursor-default list-none items-center gap-3 px-3 py-2 outline-none marker:hidden focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                <span role="cell" className="min-w-0 flex-1">{primary.cell(row)}</span>
                {rest.map((column) => <span key={column.key} role="cell" className={cn("shrink-0 text-right", column.width ?? "w-16", blockVisibility[column.priority])}>{column.cell(row)}</span>)}
                <ChevronRight aria-hidden className={cn("size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90 lg:hidden", !hidden.length && "invisible", hidden.every((column) => column.priority === 3) ? "lg:hidden" : hidden.every((column) => column.priority === 2) ? "sm:invisible" : "lg:hidden")} />
              </summary>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-dashed border-border bg-muted/20 px-3 py-2.5 sm:grid-cols-3 lg:hidden">
                {hidden.map((column) => (
                  <div key={column.key} className={hiddenOnlyBelow[column.priority]}>
                    <dt className="text-xs uppercase tracking-wide text-muted-foreground">{column.label}</dt>
                    <dd>{column.cell(row)}</dd>
                  </div>
                ))}
              </dl>
            </details>
          )
        })}
    </div>
  )
}

/** Pattern C: a real table from md; below md every row becomes a card (primary cell on top, every other column as a labelled tile). */
function CardsTable<Row>({ label, columns, rows, rowKey, groupOf }: DataTableProps<Row>) {
  const [primary, ...rest] = columns
  return (
    <>
      <div className="hidden overflow-hidden rounded-lg border border-border bg-card md:block">
        <table className="w-full text-sm tabular-nums">
          <caption className="sr-only">{label}</caption>
          <thead className="text-xs uppercase tracking-wide text-muted-foreground">
            <tr>{columns.map((column) => <th key={column.key} scope="col" className={cn("px-3 py-2.5 font-medium", column.align === "right" ? "text-right" : "text-left", column.priority === 3 && "max-lg:hidden")}>{column.label}</th>)}</tr>
          </thead>
          <tbody>
            {withGroups(rows, rowKey, groupOf,
              (group) => <tr key={`g-${group.key}`} className="border-t border-border bg-muted/40"><th scope="colgroup" colSpan={columns.length} className="px-3 py-2 text-left font-normal"><GroupHeading group={group} /></th></tr>,
              (row) => (
                <tr key={rowKey(row)} className="border-t border-border">
                  {columns.map((column) => <td key={column.key} className={cn("px-3 py-2", column.align === "right" && "text-right", column.priority === 3 && "max-lg:hidden")}>{column.cell(row)}</td>)}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <ul aria-label={label} className="space-y-2 md:hidden">
        {withGroups(rows, rowKey, groupOf,
          (group) => <li key={`g-${group.key}`} role="presentation" className="pt-2 first:pt-0"><GroupHeading group={group} as="h3" /></li>,
          (row) => (
            <li key={rowKey(row)} className="rounded-lg border border-border bg-card p-3">
              <div>{primary.cell(row)}</div>
              <dl className="mt-2.5 grid grid-cols-3 gap-x-3 gap-y-2 border-t border-border pt-2.5 tabular-nums">
                {rest.map((column) => (
                  <div key={column.key} className="min-w-0">
                    <dt className="truncate text-[11px] uppercase tracking-wide text-muted-foreground">{column.label}</dt>
                    <dd className="text-sm">{column.cell(row)}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
      </ul>
    </>
  )
}

export function DataTable<Row>({ pattern, ...props }: DataTableProps<Row> & { pattern: TablePattern }) {
  return pattern === "scroll" ? <ScrollTable {...props} /> : pattern === "priority" ? <PriorityTable {...props} /> : <CardsTable {...props} />
}

