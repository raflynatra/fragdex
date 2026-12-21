import { cn } from "cn"

const pillClassName = "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[0.6875rem] font-medium leading-none"

/** Role pill: Owner teal, Member grey. */
export function RolePill({ role }: { role: "owner" | "member" }) {
  return <span className={cn(pillClassName, role === "owner" ? "bg-primary/15 text-primary" : "bg-secondary text-muted-foreground")}>{role === "owner" ? "Owner" : "Member"}</span>
}

const statusTones = {
  good: { pill: "bg-win/15 text-win", dot: "bg-win" },
  bad: { pill: "bg-destructive/15 text-destructive", dot: "bg-destructive" },
  active: { pill: "bg-primary/15 text-primary", dot: "bg-primary" },
  neutral: { pill: "bg-secondary text-muted-foreground", dot: "bg-muted-foreground" },
}

/** Status pill: a dot plus text (API Key status, job status). The tone is a hint; the text carries the meaning. */
export function StatusPill({ tone = "neutral", hasDot = true, children }: { tone?: keyof typeof statusTones; hasDot?: boolean; children: React.ReactNode }) {
  return (
    <span className={cn(pillClassName, statusTones[tone].pill)}>
      {hasDot && <span aria-hidden className={cn("size-1.5 rounded-full", statusTones[tone].dot)} />}
      {children}
    </span>
  )
}
