"use client"

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { describeActProgress, type ProgressPoint } from "@/lib/act-progress"

/** Act progress: solid exact RR, dashed tier steps for Matches without RR. Client-only for Recharts. */
export function ActProgressChart({ points }: { points: ProgressPoint[] }) {
  const hasDashed = points.some((point) => point.estimated !== null && !point.tracked)
  return (
    <section className="rounded-lg border border-border bg-card/80 p-4 backdrop-blur-sm" aria-label="Act progress">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xs uppercase tracking-wide text-muted-foreground">Act progress</h2>
        <p className="text-xs text-muted-foreground">RR since tracking began{hasDashed ? " · dashed: tier only, no RR data" : ""}</p>
      </div>
      <p className="sr-only">{describeActProgress(points)}</p>
      <div className="mt-3 h-40">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="var(--border)" vertical={false} />
            <XAxis dataKey="index" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickLine={false} axisLine={false} />
            <YAxis domain={["dataMin - 20", "dataMax + 20"]} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickLine={false} axisLine={false} width={44} />
            <Tooltip
              contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", fontSize: 12 }}
              labelFormatter={(index) => `Match ${index}`}
              formatter={(value, name) => [value, name === "exact" ? "Rating" : "Rating (tier only)"]}
            />
            <Line dataKey="estimated" type="stepAfter" stroke="var(--primary)" strokeDasharray="4 4" strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line dataKey="exact" type="linear" stroke="var(--primary)" strokeWidth={2} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  )
}
