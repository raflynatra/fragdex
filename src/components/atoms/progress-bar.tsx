/** Thin progress bar; omit `percent` for an indeterminate (pulsing) bar when the total is unknown. */
export function ProgressBar({ percent, label }: { percent?: number; label: string }) {
  const isDeterminate = percent !== undefined
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={isDeterminate ? percent : undefined}
      className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
    >
      <div
        className={isDeterminate ? "h-full rounded-full bg-primary transition-[width]" : "h-full w-1/3 animate-pulse rounded-full bg-primary"}
        style={{ ...(isDeterminate ? { width: `${percent}%` } : {}), boxShadow: "0 0 8px var(--primary)" }}
      />
    </div>
  )
}
