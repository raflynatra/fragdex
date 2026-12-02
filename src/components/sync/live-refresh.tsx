"use client"

import { useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import { readLatestJobMarker } from "@/app/actions/sync"

const POLL_INTERVAL_MS = 10_000

/** Polls the latest job marker and calls router.refresh() only when it changes (scroll and URL tab survive). Renders nothing. */
export function LiveRefresh() {
  const router = useRouter()
  const lastMarker = useRef<string | null>(null)

  useEffect(() => {
    let isStopped = false
    async function poll() {
      if (document.hidden) return
      try {
        const marker = await readLatestJobMarker()
        if (isStopped) return
        if (lastMarker.current !== null && marker !== lastMarker.current) router.refresh()
        lastMarker.current = marker
      } catch {
        // transient network error: try again next tick
      }
    }
    void poll() // baseline, so the first poll never refreshes
    const intervalId = setInterval(poll, POLL_INTERVAL_MS)
    return () => {
      isStopped = true
      clearInterval(intervalId)
    }
  }, [router])

  return null
}
