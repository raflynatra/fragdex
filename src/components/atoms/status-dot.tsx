import { cn } from "cn"

/** Decorative status dot: pulsing primary while `active`, muted otherwise. Pair it with text. */
export function StatusDot({ active, className }: { active?: boolean; className?: string }) {
  return <span aria-hidden className={cn("size-2 shrink-0 rounded-full", active ? "animate-pulse bg-primary" : "bg-muted-foreground", className)} />
}
