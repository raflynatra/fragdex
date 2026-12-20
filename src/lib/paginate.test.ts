import { describe, expect, it } from "vitest"
import { paginate, parsePage } from "./paginate"

const rows = Array.from({ length: 45 }, (_, index) => index)

describe("paginate", () => {
  it("shows 20 rows with a 1-based range", () => {
    expect(paginate(rows, 1)).toMatchObject({ page: 1, pageCount: 3, from: 1, to: 20, total: 45 })
    expect(paginate(rows, 3)).toMatchObject({ page: 3, from: 41, to: 45 })
    expect(paginate(rows, 3).items).toHaveLength(5)
  })
  it("clamps a page past the end and handles no rows", () => {
    expect(paginate(rows, 9).page).toBe(3)
    expect(paginate([], 1)).toMatchObject({ page: 1, pageCount: 1, from: 0, to: 0 })
  })
  it("parses the page param", () => {
    expect([parsePage("2"), parsePage("0"), parsePage("x"), parsePage(undefined)]).toEqual([2, 1, 1, 1])
  })
})
