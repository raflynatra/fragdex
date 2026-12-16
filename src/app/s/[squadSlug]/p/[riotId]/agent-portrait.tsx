"use client"

import { useState } from "react"

/** Hot-linked agent portrait; falls back to a grey block when the image fails to load. */
export function AgentPortrait({ src, name }: { src: string | null; name: string }) {
  const [failed, setFailed] = useState(false)
  if (!src || failed) return <div className="h-full w-full rounded-md bg-muted/50" aria-hidden />
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={name} loading="lazy" onError={() => setFailed(true)} className="h-full object-contain object-right" />
}
