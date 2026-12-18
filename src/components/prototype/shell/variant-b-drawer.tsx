"use client"

import { useEffect, useState, type ReactNode } from "react"
import { Menu, X } from "lucide-react"

/** Below md: a menu button opening the sidebar content as a left drawer; it closes on Escape, on the backdrop and on any link inside. */
export function MobileDrawer({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false)
  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (event: KeyboardEvent) => event.key === "Escape" && setIsOpen(false)
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [isOpen])
  return (
    <>
      <button type="button" aria-label="Open menu" aria-expanded={isOpen} onClick={() => setIsOpen(true)} className="flex size-11 cursor-pointer items-center justify-center rounded-lg outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
        <Menu className="size-5" aria-hidden />
      </button>
      {isOpen && (
        <div className="fixed inset-x-0 bottom-0 top-7 z-40" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" onClick={() => setIsOpen(false)} className="absolute inset-0 cursor-default bg-black/60" />
          <div className="relative flex h-full w-72 max-w-[85vw] flex-col overflow-y-auto border-r border-border bg-background" onClick={(event) => (event.target as HTMLElement).closest("a") && setIsOpen(false)}>
            <button type="button" aria-label="Close menu" onClick={() => setIsOpen(false)} className="absolute right-2 top-2 flex size-11 cursor-pointer items-center justify-center rounded-lg outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"><X className="size-5" aria-hidden /></button>
            {children}
          </div>
        </div>
      )}
    </>
  )
}
