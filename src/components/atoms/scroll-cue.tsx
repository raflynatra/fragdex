import { cn } from "cn"

/** The one overflow cue: content that scrolls sideways inside a card fades out at the right edge. `snap` makes a row of cards snap. */
export function ScrollCue({ snap, className, children, ...rest }: { snap?: boolean; className?: string; children: React.ReactNode } & Omit<React.HTMLAttributes<HTMLDivElement>, "className" | "children">) {
  return (
    <div {...rest} className={cn("overflow-x-auto pr-8 [mask-image:linear-gradient(to_right,#000_calc(100%-2rem),transparent)]", snap && "snap-x snap-mandatory [&>*]:snap-start", className)}>
      {children}
    </div>
  )
}
