"use client"

import { useCallback, useEffect, useRef, useState, useTransition } from "react"
import { unstable_rethrow } from "next/navigation"
import { acceptPersonalInvite } from "@/app/actions/invites"
import { Button } from "@/components/ui/button"

/**
 * Uses the personal link as soon as a person can see the page. A GET changes nothing, so link previews and prefetches (which run no
 * effects) can't spend it, and neither can a browser prerender or a background tab, which this waits out. The button is the retry.
 */
export function AcceptInvite({ token }: { token: string }) {
  const [isPending, startTransition] = useTransition()
  const [hasFailed, setHasFailed] = useState(false)
  const hasStartedRef = useRef(false)

  const buttonRef = useRef<HTMLButtonElement>(null)

  const accept = useCallback(() => {
    hasStartedRef.current = true
    setHasFailed(false)
    startTransition(async () => {
      const formData = new FormData()
      formData.set("token", token)
      try {
        await acceptPersonalInvite(formData)
      } catch (error) {
        unstable_rethrow(error) // the redirect to Home
        setHasFailed(true)
      }
    })
  }, [token])

  useEffect(() => {
    function acceptWhenSeen() {
      const isPrerendering = (document as Document & { prerendering?: boolean }).prerendering
      if (hasStartedRef.current || isPrerendering || document.visibilityState !== "visible") return
      accept()
    }
    acceptWhenSeen()
    document.addEventListener("visibilitychange", acceptWhenSeen)
    document.addEventListener("prerenderingchange", acceptWhenSeen)
    return () => {
      document.removeEventListener("visibilitychange", acceptWhenSeen)
      document.removeEventListener("prerenderingchange", acceptWhenSeen)
    }
  }, [accept])

  // Unmounting after a try means the page changed in place (the link was not usable): focus the new heading so it is announced.
  useEffect(() => () => {
    if (!hasStartedRef.current) return
    requestAnimationFrame(() => {
      if (buttonRef.current?.isConnected || !window.location.pathname.startsWith("/invite/")) return // still here, or off to Home
      const heading = document.querySelector("h1")
      if (!heading) return
      heading.tabIndex = -1
      heading.focus()
    })
  }, [])

  return (
    <div className="flex flex-col gap-3">
      {hasFailed && <p role="alert" className="text-center text-sm text-destructive">Something went wrong. Try again.</p>}
      {/* aria-disabled, not disabled: a disabled button drops focus to <body> while joining */}
      <Button ref={buttonRef} type="button" className="h-11 w-full text-base aria-disabled:opacity-50" aria-disabled={isPending} onClick={() => !isPending && accept()}>{isPending ? "Joining…" : "Join Squad"}</Button>
    </div>
  )
}
