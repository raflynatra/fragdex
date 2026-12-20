"use client"

import { Area, CartesianGrid, ComposedChart, Line, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { describeActProgress, tierIdOfElo, type ProgressPoint } from "@/lib/act-progress"
import { SectionHeading } from "@/components/atoms/section-heading"

/** Act progress: solid exact RR, dashed tier steps for Matches without RR. Client-only for Recharts. `tierNames` maps tier id to name for the y-axis boundaries. */
export function ActProgressChart({ points, tierNames = {} }: { points: ProgressPoint[]; tierNames?: Record<number, string> }) {
  const hasDashed = points.some((point) => point.estimated !== null && !point.tracked)
  const lastPoint = points[points.length - 1]
  const lowest = Math.min(...points.map((point) => point.elo)) - 20
  const highest = Math.max(...points.map((point) => point.elo)) + 20
  const boundaries: number[] = []
  for (let boundary = Math.ceil(lowest / 100) * 100; boundary <= highest; boundary += 100) boundaries.push(boundary)
  const hasTierLabels = boundaries.length > 0 && boundaries.every((boundary) => tierNames[tierIdOfElo(boundary)])
  return (
    <section className="rounded-lg border border-border bg-card/80 p-4 backdrop-blur-sm" aria-label="Act progress">
      <div className="flex items-baseline justify-between gap-2">
        <SectionHeading as="h2" className="text-xs text-muted-foreground">Act progress</SectionHeading>
        <p className="text-right text-xs text-muted-foreground">{points.length} Matches · RR since tracking began{hasDashed ? " · dashed: tier only" : ""}</p>
      </div>
      <p className="sr-only">{describeActProgress(points)}</p>
      <div className="mt-3 h-40">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={points} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="act-progress-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.35} />
                <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--border)" vertical={false} />
            <XAxis dataKey="index" hide />
            <YAxis
              domain={[lowest, highest]}
              ticks={hasTierLabels ? boundaries : undefined}
              tickFormatter={hasTierLabels ? (boundary: number) => tierNames[tierIdOfElo(boundary)] : undefined}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={hasTierLabels ? 76 : 44}
            />
            <Tooltip
              contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", fontSize: 12 }}
              labelFormatter={(index) => `Match ${index}`}
              formatter={(value, name) => [value, name === "exact" ? "Rating" : "Rating (tier only)"]}
            />
            <Area dataKey="elo" type="linear" stroke="none" fill="url(#act-progress-fill)" isAnimationActive={false} tooltipType="none" />
            <Line dataKey="estimated" type="stepAfter" stroke="var(--primary)" strokeDasharray="4 4" strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line dataKey="exact" type="linear" stroke="var(--primary)" strokeWidth={2} dot={false} isAnimationActive={false} />
            <ReferenceDot x={lastPoint.index} y={lastPoint.elo} r={4} fill="var(--primary)" stroke="var(--card)" ifOverflow="extendDomain" />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </section>
  )
}
