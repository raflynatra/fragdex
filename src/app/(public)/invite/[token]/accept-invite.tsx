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

  const accept = useCallback(() => {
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
      hasStartedRef.current = true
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

  return (
    <div className="flex flex-col gap-3">
      {hasFailed && <p role="alert" className="text-center text-sm text-destructive">Something went wrong. Try again.</p>}
      <Button type="button" className="h-11 w-full text-base" disabled={isPending} onClick={accept}>{isPending ? "Joining…" : "Join Squad"}</Button>
    </div>
  )
}
