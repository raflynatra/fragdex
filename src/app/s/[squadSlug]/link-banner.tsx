"use client"

import { useState, type MouseEvent } from "react"
import Link from "next/link"
import { dismissLinkBanner } from "@/app/actions/link-banner"
import { Button } from "@/components/ui/button"

/**
 * Tells a viewer with no Linked Player how to get one. Dismissing has the server set a cookie that Home reads, so a dismissed banner is never sent (no flash). `settingsHref` is the Owner's version; a Member has none.
 */
export function LinkBanner({ squadSlug, settingsHref }: { squadSlug: string; settingsHref: string | null }) {
  const [isDismissed, setIsDismissed] = useState(false)
  if (isDismissed) return null

  function dismiss(event: MouseEvent<HTMLElement>) {
    // The button is about to go: move focus to the page title, found from here (a kept, hidden page may hold another h1).
    const pageTitle = event.currentTarget.closest("section")?.parentElement?.querySelector("h1")
    pageTitle?.setAttribute("tabindex", "-1")
    pageTitle?.focus()
    setIsDismissed(true)
    dismissLinkBanner(squadSlug).catch(() => {}) // on failure the banner just returns on the next load
  }

  return (
    <section aria-label="Linked Player" className="mt-4 flex items-center justify-between gap-4 rounded-lg border border-border bg-muted/30 px-4 py-3 text-sm">
      <p className="min-w-0 flex-1">
        {settingsHref === null ? "You're not linked to a player yet. Ask the Owner to link you." : (
          <>
            You&apos;re not linked to a player yet.{" "}
            <Link href={settingsHref} className="inline-flex items-center rounded-md text-primary underline underline-offset-4 outline-none max-md:min-h-11 focus-visible:ring-2 focus-visible:ring-ring">
              Link yourself in Settings&nbsp;→&nbsp;Members
            </Link>
          </>
        )}
      </p>
      <Button type="button" variant="ghost" size="sm" className="max-md:h-11" onClick={dismiss}>Dismiss</Button>
    </section>
  )
}
