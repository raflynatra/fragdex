"use client"

import { useState, type MouseEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"

/**
 * Tells a viewer with no Linked Player how to get one. Dismissing writes `dismissCookieName`, which Home reads on the
 * server, so a dismissed banner is never sent (no flash). `settingsHref` is the Owner's version; a Member has none.
 */
export function LinkBanner({ dismissCookieName, settingsHref }: { dismissCookieName: string; settingsHref: string | null }) {
  const router = useRouter()
  const [isDismissed, setIsDismissed] = useState(false)
  if (isDismissed) return null

  function dismiss(event: MouseEvent<HTMLElement>) {
    document.cookie = `${dismissCookieName}=1; path=/; max-age=31536000; samesite=lax`
    // The button is about to go: move focus to the page title, found from here (a kept, hidden page may hold another h1).
    const pageTitle = event.currentTarget.closest("section")?.parentElement?.querySelector("h1")
    pageTitle?.setAttribute("tabindex", "-1")
    pageTitle?.focus()
    setIsDismissed(true)
    router.refresh() // drops the router's cached copy of Home, which still holds the banner
  }

  return (
    <section aria-label="Linked Player" className="mt-4 flex items-center justify-between gap-4 rounded-lg border border-border bg-muted/30 px-4 py-3 text-sm">
      <p className="min-w-0 flex-1">
        {settingsHref === null ? "You're not linked to a player yet. Ask the Owner to link you." : (
          <>
            You&apos;re not linked to a player yet.{" "}
            <Link href={settingsHref} className="inline-flex items-center rounded-md text-primary underline underline-offset-4 outline-none max-md:min-h-11 focus-visible:ring-2 focus-visible:ring-ring">
              Link yourself in Settings → Members
            </Link>
          </>
        )}
      </p>
      <Button type="button" variant="ghost" size="sm" className="max-md:h-11" onClick={dismiss}>Dismiss</Button>
    </section>
  )
}
