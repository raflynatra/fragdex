import Link from "next/link"
import { cn } from "cn"
import { ColumnGuide, EconomyView, ExcludedNote, metaLine, mapBackground, resultOf, RoundsView, ScoreTable, SquadCards, TeamRank } from "./parts"
import { TABS, type VariantProps } from "./types"

/** A, "Tidy tabs": today's structure, fixed. Compact banner (score and map on one line, one time reference, ranks in one line), underline tabs, auto-fit squad cards, a sticky-name scoreboard that scrolls sideways inside its card. */
export function MatchA({ proto, tab, tabHref, roundHref }: VariantProps) {
  const { squadTeam, enemyTeam, word, colour } = resultOf(proto)
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 space-y-4 px-4 py-4 sm:px-6 sm:py-6">
      <header className="rounded-lg border border-border bg-cover bg-center p-4 sm:p-6" style={mapBackground(proto)}>
        <p className="text-xs font-medium uppercase tracking-wider text-primary">{metaLine(proto)}</p>
        <div className="mt-1 flex flex-wrap items-baseline gap-x-5 gap-y-0">
          <h1 className="whitespace-nowrap font-display text-4xl font-bold uppercase leading-tight sm:text-6xl">
            <span className={colour}>{word}</span>{" "}
            <span className="font-mono"><span className="text-win">{squadTeam.roundsWon}</span> : <span className="text-loss">{squadTeam.roundsLost}</span></span>
          </h1>
          <p className="font-display text-lg font-semibold uppercase tracking-wider sm:text-xl">{proto.mapName}</p>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1">
          <span className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-win">Your team <TeamRank team={squadTeam} tiers={proto.tiers} /></span>
          <span className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-loss">Enemy <TeamRank team={enemyTeam} tiers={proto.tiers} /></span>
        </div>
        <ExcludedNote proto={proto} />
      </header>
      <nav aria-label="Match sections" className="flex gap-4 border-b border-border">
        {TABS.map((tabItem) => (
          <Link key={tabItem.key} href={tabHref(tabItem.key)} scroll={false} aria-current={tabItem.key === tab ? "page" : undefined}
            className={cn("-mb-px flex min-h-11 items-center border-b-2 px-2 text-sm", tabItem.key === tab ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>{tabItem.label}</Link>
        ))}
      </nav>
      {tab === "scoreboard" && (
        <>
          <SquadCards proto={proto} />
          <ScoreTable proto={proto} team={squadTeam} label="Your team" labelColour="text-win" />
          <ScoreTable proto={proto} team={enemyTeam} label="Enemy team" labelColour="text-loss" />
          <ColumnGuide />
        </>
      )}
      {tab === "rounds" && <RoundsView proto={proto} hrefFor={roundHref} stripMode="wrap" />}
      {tab === "economy" && <EconomyView proto={proto} />}
    </main>
  )
}
