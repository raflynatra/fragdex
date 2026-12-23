import { cn } from "cn"
import { formatPercent } from "@/lib/format-stat"

/** A rate on fewer Matches than this is muted and marked "n<5". */
export const LOW_SAMPLE = 5

/** Rate colour: 50% or more green, below 45% red, anything between neutral. */
export const rateTone = (percent: number | null) => (percent === null ? "" : percent >= 50 ? "text-win" : percent < 45 ? "text-loss" : "")

/** Win% coloured by the rate rule; under 5 Matches it is muted with an "n<5" marker. */
export function WinPercent({ percent, sample }: { percent: number | null; sample: number }) {
  const isLowSample = sample < LOW_SAMPLE
  return (
    <span className={cn("whitespace-nowrap", isLowSample ? "text-muted-foreground" : cn("font-semibold", rateTone(percent)))}>
      {formatPercent(percent)}
      {isLowSample && <span title={`Only ${sample} ${sample === 1 ? "Match" : "Matches"}: too few to colour`} className="ml-1 text-[10px]">n&lt;{LOW_SAMPLE}</span>}
    </span>
  )
}
