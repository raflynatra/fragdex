import { cn } from "cn"
import type { MatchResult } from "@/lib/directory"

const pipClassName: Record<MatchResult, string> = {
  W: "h-5 bg-win",
  L: "h-3 bg-loss",
  D: "h-4 bg-draw",
}

/** Last-N results, newest first in `results`; shown oldest to newest with the older half faded. */
export function ResultPips({ results }: { results: MatchResult[] }) {
  const oldestFirst = [...results].reverse()
  return (
    <div className="flex h-5 items-end gap-1" role="img" aria-label={`Last ${results.length}: ${results.join(" ")}`}>
      {oldestFirst.map((result, index) => (
        <span key={index} className={cn("w-1.5 rounded-sm", pipClassName[result], index < oldestFirst.length / 2 && "opacity-50")} />
      ))}
    </div>
  )
}
