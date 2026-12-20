export const PAGE_SIZE = 20

export interface Page<T> {
  items: T[]
  /** 1-based, clamped into range. */
  page: number
  pageCount: number
  /** 1-based range of the shown rows; 0 and 0 when empty. */
  from: number
  to: number
  total: number
}

/** The `?page=` param as a page number; anything unusable is page 1. */
export function parsePage(rawPage: string | string[] | undefined): number {
  const pageNumber = Number.parseInt(Array.isArray(rawPage) ? rawPage[0] : (rawPage ?? ""), 10)
  return Number.isFinite(pageNumber) && pageNumber > 0 ? pageNumber : 1
}

/** One page of `items` (newest first stays first); `requestedPage` past the end shows the last page. */
export function paginate<T>(items: T[], requestedPage: number, pageSize = PAGE_SIZE): Page<T> {
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize))
  const page = Math.min(requestedPage, pageCount)
  const start = (page - 1) * pageSize
  const pageItems = items.slice(start, start + pageSize)
  return { items: pageItems, page, pageCount, from: pageItems.length ? start + 1 : 0, to: start + pageItems.length, total: items.length }
}
