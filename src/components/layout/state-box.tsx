"use client"

import { useRouter } from "next/navigation"
import { cn } from "cn"
import { Button } from "@/components/ui/button"

const boxClassName = "rounded-lg border border-border bg-muted/30 p-6 text-sm"

/** Shared empty state: what is missing for the current filter, plus what fills it or a way out. */
export function EmptyBox({ message, hint }: { message: string; hint?: React.ReactNode }) {
  return (
    <div className={boxClassName}>
      <p>{message}</p>
      {hint && <p className="mt-1 text-muted-foreground">{hint}</p>}
    </div>
  )
}

/** Shared loading state: a skeleton block sized like the final content (use as a Suspense fallback). */
export function LoadingBox({ className }: { className?: string }) {
  return (
    <div
      role="status"
      aria-label="Loading"
      className={cn("animate-pulse rounded-lg border border-border bg-muted/50", className ?? "h-32")}
    />
  )
}

/**
 * Shared error state. Retry calls `onRetry` when given (pass the error.tsx boundary's `retry`),
 * otherwise refreshes the route.
 */
export function ErrorBox({ onRetry }: { onRetry?: () => void }) {
  const router = useRouter()
  return (
    <div role="alert" className={cn(boxClassName, "flex items-center justify-between gap-4")}>
      <p>Couldn&apos;t load this. Try again</p>
      <Button variant="outline" size="sm" onClick={onRetry ?? (() => router.refresh())}>
        Retry
      </Button>
    </div>
  )
}
