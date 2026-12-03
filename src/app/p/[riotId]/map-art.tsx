"use client"

import { useState } from "react"

/** Hot-linked map art; falls back to a grey block (same box) when the image fails to load. */
export function MapArt({ src, name, className }: { src: string | null; name: string; className: string }) {
  const [failed, setFailed] = useState(false)
  if (!src || failed) return <div className={`${className} bg-muted`} aria-hidden />
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={name} loading="lazy" onError={() => setFailed(true)} className={`${className} object-cover`} />
}
