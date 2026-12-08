"use client"

// Variant B only: turns the header Admin avatar into the drawer button.
import type { ReactNode } from "react"
import { useSearchParams } from "next/navigation"

export function PrototypeAdminTrigger({ children }: { children: ReactNode }) {
  const isDrawerVariant = useSearchParams().get("variant") === "B"
  if (!isDrawerVariant) return <>{children}</>
  return (
    <button type="button" aria-label="Edit squad" onClick={() => window.dispatchEvent(new Event("proto-open-drawer"))} className="rounded-full outline-none ring-2 ring-primary focus-visible:ring-offset-2">
      {children}
    </button>
  )
}
