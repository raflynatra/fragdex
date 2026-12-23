import type { ReactNode } from "react"
import { cn } from "cn"
import { ExpandRow, PanelList } from "./expand-row"

/** Priority 1 shows at every width, 2 from sm (640 px), 3 from lg (1024 px). Columns that don't fit are in the row's expander. */
export type Column<Row> = {
  key: string
  label: string
  priority: 1 | 2 | 3
  /** Numbers: right-aligned and mono. */
  align?: "right"
  /** Tailwind width of the cell, e.g. "w-20". The first column takes the remaining space and truncates. */
  width?: string
  cell: (row: Row) => ReactNode
}

const shownFrom = { 1: "", 2: "max-sm:hidden", 3: "max-lg:hidden" } as const
/** A column that is hidden in the row is listed in the panel; panel items of priority 2 only show below sm (the panel itself hides at lg). */
const panelItemClass = { 1: "hidden", 2: "sm:hidden", 3: "" } as const

/** A player under this many Matches in the Mode and Act is greyed out and can't lead a stat (Squad Standing, Awards, Compare). */
export const MIN_LEAD_MATCHES = 10

/**
 * Table pattern B. Plain rows with every column from lg; below lg each row shows its priority columns and an expander lists the rest.
 * `isRowMuted` greys a row (the 10-Match rule); `selectedRowKey` highlights one row.
 */
export function DataTable<Row>({ label, columns, rows, rowKey, rowLabel, isRowMuted, isRowTracked, selectedRowKey, panelHeading, renderDetail }: {
  label: string
  columns: Column<Row>[]
  rows: Row[]
  rowKey: (row: Row) => string
  /** Names the row for its expander button. */
  rowLabel: (row: Row) => string
  isRowMuted?: (row: Row) => boolean
  /** A tracked player's row: teal tint and `data-tracked`. */
  isRowTracked?: (row: Row) => boolean
  selectedRowKey?: string
  /** Shown above the expander's stat list (e.g. the full name of a truncated first cell). */
  panelHeading?: (row: Row) => ReactNode
  /** Extra content under the expander's stat list. A row with a detail expands at every width (hidden columns only list where the row hides them). */
  renderDetail?: (row: Row) => ReactNode
}) {
  const [primaryColumn, ...otherColumns] = columns
  const hiddenColumns = otherColumns.filter((column) => column.priority > 1)
  const expandVisibility = hiddenColumns.some((column) => column.priority === 3) ? "lg:hidden" : hiddenColumns.length ? "sm:hidden" : null
  const details = rows.map((row) => renderDetail?.(row) ?? null)
  const headerExpandVisibility = details.some(Boolean) ? "" : expandVisibility
  const cellClassName = (column: Column<Row>) => cn("shrink-0", column.width ?? "w-16", column.align === "right" && "text-right font-mono", shownFrom[column.priority])
  return (
    <div role="table" aria-label={label} className="rounded-lg border border-border bg-card text-sm">
      <div role="row" className="flex items-center gap-2 px-3 py-2.5 text-[11px] uppercase tracking-wider text-muted-foreground sm:gap-3">
        <span role="columnheader" className="min-w-0 flex-1">{primaryColumn.label}</span>
        {otherColumns.map((column) => <span key={column.key} role="columnheader" className={cellClassName(column)}>{column.label}</span>)}
        {headerExpandVisibility !== null && <span aria-hidden className={cn("w-9 shrink-0", headerExpandVisibility)} />}
      </div>
      {rows.map((row, rowIndex) => {
        const detail = details[rowIndex]
        const rowExpandVisibility = detail ? "" : expandVisibility
        return (
        <ExpandRow
          key={rowKey(row)}
          label={rowLabel(row)}
          expandVisibility={rowExpandVisibility ?? ""}
          isTracked={isRowTracked?.(row)}
          className={cn("border-t border-border", isRowMuted?.(row) && "opacity-50", (selectedRowKey === rowKey(row) || isRowTracked?.(row)) && "bg-primary/10")}
          summary={<>
            <div role="cell" className="min-w-0 flex-1">{primaryColumn.cell(row)}</div>
            {otherColumns.map((column) => <div key={column.key} role="cell" className={cellClassName(column)}>{column.cell(row)}</div>)}
          </>}
          panel={rowExpandVisibility !== null ? <><PanelList heading={panelHeading?.(row)} items={hiddenColumns.map((column) => ({ key: column.key, label: column.label, value: column.cell(row), isNumeric: column.align === "right", className: detail && column.priority === 3 ? "lg:hidden" : panelItemClass[column.priority] }))} />{detail}</> : null}
        />
        )
      })}
    </div>
  )
}

/** Shown under a table whose column was left out because it is empty for every row; the column returns once a row has data. */
export function HiddenColumnNote({ children }: { children: ReactNode }) {
  return <p className="rounded-lg border border-dashed border-border px-3 py-2.5 text-sm text-muted-foreground">{children}</p>
}
