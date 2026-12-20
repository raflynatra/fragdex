import { useId } from "react"
import { Button } from "@/components/ui/button"

/** A disabled button with its reason printed next to it, so it never looks like a broken link. */
export function DisabledButton({ reason, variant, children }: { reason: string; variant?: React.ComponentProps<typeof Button>["variant"]; children: React.ReactNode }) {
  const reasonId = useId()
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button type="button" variant={variant} disabled aria-describedby={reasonId}>{children}</Button>
      <span id={reasonId} className="text-xs text-muted-foreground">{reason}</span>
    </span>
  )
}
