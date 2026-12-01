/* eslint-disable @next/next/no-img-element -- hot-linked valorant-api art at fixed small sizes */
export function RankEmblem({ iconUrl, name, size = 40 }: { iconUrl: string | null; name: string; size?: number }) {
  if (!iconUrl) return <span style={{ width: size, height: size }} className="inline-block shrink-0 rounded-full bg-muted" aria-hidden />
  return <img src={iconUrl} alt={name} width={size} height={size} className="shrink-0" />
}
