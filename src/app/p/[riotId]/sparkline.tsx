const WIDTH = 120
const HEIGHT = 32
const PADDING = 3

/** Per-Match trend line with area and end dot: green if the last point is at or above the first, else red. Needs 2+ points. */
export function Sparkline({ points, label }: { points: number[]; label: string }) {
  if (points.length < 2) return <div className="h-8" aria-hidden />
  const min = Math.min(...points)
  const span = Math.max(...points) - min || 1
  const coordinates = points.map((point, index) => [
    PADDING + (index / (points.length - 1)) * (WIDTH - 2 * PADDING),
    HEIGHT - PADDING - ((point - min) / span) * (HEIGHT - 2 * PADDING),
  ])
  const line = coordinates.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")
  const [endX, endY] = coordinates[coordinates.length - 1]
  const colour = points[points.length - 1] >= points[0] ? "text-win" : "text-loss"
  return (
    <div className={`relative h-8 w-full ${colour}`}>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="h-8 w-full" role="img" aria-label={label} preserveAspectRatio="none">
        <polygon points={`${PADDING},${HEIGHT} ${line} ${WIDTH - PADDING},${HEIGHT}`} fill="currentColor" opacity={0.15} />
        <polyline points={line} fill="none" stroke="currentColor" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      </svg>
      {/* HTML dot: a circle inside the stretched SVG would render as an ellipse */}
      <span aria-hidden className="absolute size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-current" style={{ left: `${(endX / WIDTH) * 100}%`, top: `${(endY / HEIGHT) * 100}%` }} />
    </div>
  )
}
