import { notFound } from "next/navigation"

/** Prototype routes exist only under `next dev`; call it from every prototype layout and page. */
export function assertDevOnly() {
  if (process.env.NODE_ENV !== "development") notFound()
}
