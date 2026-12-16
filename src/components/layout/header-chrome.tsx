"use client"

import type { ReactNode } from "react"
import { usePathname } from "next/navigation"

/** App chrome (nav, selects, sync, account) for signed-in pages; the sign-in page shows the brand only. */
export function HeaderChrome({ children }: { children: ReactNode }) {
  return usePathname() === "/sign-in" ? null : children
}
