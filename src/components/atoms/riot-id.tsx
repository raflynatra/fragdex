import { cn } from "cn"

/** A Riot ID on one line: the name truncates, the muted #tag stays. Screen readers get the unsplit string (the two flex items would read with a space). */
export function RiotId({ riotId, className }: { riotId: string; className?: string }) {
  const [name, tag] = riotId.split("#")
  return (
    <span title={riotId} className={cn("relative flex min-w-0 font-semibold", className)}>
      <span className="sr-only">{riotId}</span>
      <span aria-hidden className="truncate">{name}</span>
      {tag !== undefined && <span aria-hidden className="shrink-0 text-muted-foreground">#{tag}</span>}
    </span>
  )
}
