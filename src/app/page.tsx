import { Suspense } from "react"
import Link from "next/link"
import { connection } from "next/server"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { getContent, getContentName, getMainAgentIds } from "@/content/cache"
import { openDatabase } from "@/db/connection"
import { getActSeasonIds } from "@/db/match-filter"
import { getTrackedPlayerCards } from "@/db/stats"
import { carryParams, profileHref, resolveAct } from "@/lib/act-filter"
import { formatAcs, formatKd } from "@/lib/format-stat"

async function TrackedPlayerCards({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { act: rawAct, mode: rawMode } = await searchParams
  await connection() // request-time read: no build-time DB dependence
  const { sqlite, db } = openDatabase()
  const seasonId = resolveAct(rawAct, getActSeasonIds(db))
  const cards = getTrackedPlayerCards(db, "competitive", seasonId)
  const carriedParams = new URLSearchParams()
  if (typeof rawMode === "string") carriedParams.set("mode", rawMode)
  if (typeof rawAct === "string") carriedParams.set("act", rawAct)
  const mainAgents = new Map(
    [...getMainAgentIds(db)].map(([puuid, agentId]) => [
      puuid,
      { iconUrl: getContent(db, "agent", agentId)?.iconUrl ?? null, name: getContentName(db, "agent", agentId) ?? "?" },
    ]),
  )
  sqlite.close()

  if (cards.length === 0) {
    return (
      <p className="text-muted-foreground">
        No Tracked Player yet. Add a Riot ID to the config file and start the app.
      </p>
    )
  }

  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => {
        const mainAgent = mainAgents.get(card.puuid)
        return (
        <li key={card.puuid} className="rounded-lg border border-border bg-card p-4">
          <div className="flex items-center gap-2">
            {mainAgent && (
              <Avatar title={mainAgent.name}>
                {mainAgent.iconUrl && <AvatarImage src={mainAgent.iconUrl} alt={mainAgent.name} />}
                <AvatarFallback>{mainAgent.name.slice(0, 2)}</AvatarFallback>
              </Avatar>
            )}
            <p className="font-display text-lg font-semibold">
              <Link href={carryParams(profileHref(card.riotId), carriedParams)} className="rounded-md outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                {card.riotId}
              </Link>
              {card.isAdmin && <span className="ml-2 text-sm text-primary">You</span>}
            </p>
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
            <div>
              <dt className="text-muted-foreground">ACS</dt>
              <dd className="font-mono">{formatAcs(card.acs)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">K/D</dt>
              <dd className="font-mono">{formatKd(card.kd)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Matches</dt>
              <dd className="font-mono">{card.matchCount}</dd>
            </div>
          </dl>
        </li>
        )
      })}
    </ul>
  )
}

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <div className="p-6">
      <h1 className="mb-4 text-2xl font-semibold">The squad</h1>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <TrackedPlayerCards searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
