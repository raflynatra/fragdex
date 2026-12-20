import Link from "next/link"
import type { Page } from "@/lib/paginate"

const buttonClassName = "inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm md:min-h-9"

/** Newer and Older links with the range label. `hrefFor(page)` builds each link; a missing neighbour shows as a disabled button. */
export function Pagination({ paging, hrefFor }: { paging: Pick<Page<unknown>, "page" | "pageCount" | "from" | "to" | "total">; hrefFor: (page: number) => string }) {
  const activeClassName = `${buttonClassName} outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring`
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
      {paging.page > 1 ? <Link href={hrefFor(paging.page - 1)} rel="prev" className={activeClassName}>← Newer</Link> : <span aria-disabled="true" className={`${buttonClassName} opacity-40`}>← Newer</span>}
      <span className="text-center font-mono text-xs">{paging.from}–{paging.to} of {paging.total}</span>
      {paging.page < paging.pageCount ? <Link href={hrefFor(paging.page + 1)} rel="next" className={activeClassName}>Older →</Link> : <span aria-disabled="true" className={`${buttonClassName} opacity-40`}>Older →</span>}
    </nav>
  )
}
