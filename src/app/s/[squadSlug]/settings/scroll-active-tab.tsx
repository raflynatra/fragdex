"use client"

import { useEffect, useRef } from "react"

/** Placed first inside the tab nav: on mount, scrolls the `aria-current` tab into view so it isn't left under the fade cue at 390 px. */
export function ScrollActiveTabIntoView() {
  const markerRef = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    markerRef.current?.parentElement?.querySelector("[aria-current]")?.scrollIntoView({ inline: "nearest", block: "nearest" })
  }, [])
  return <span ref={markerRef} hidden />
}
