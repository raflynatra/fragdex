import type { ReactNode } from "react"
import { Crown, Droplet, Flame, Target, TrendingUp, Trophy } from "lucide-react"
import { cn } from "cn"

/** Illustrative only: invented names and numbers, labelled "Sample data". Never real DB data, because this page is public. */
const players = [
  { name: "Player One", rank: "Diamond 3", acs: 274, kd: "1.39", win: "70%", form: "wwlwwwlww" },
  { name: "Player Two", rank: "Platinum 2", acs: 231, kd: "1.12", win: "56%", form: "lwwlwlwwl" },
  { name: "Player Three", rank: "Platinum 3", acs: 208, kd: "1.01", win: "51%", form: "wllwwlwlw" },
  { name: "Player Four", rank: "Silver 3", acs: 170, kd: "0.86", win: "44%", form: "llwlwlllw" },
]

/** Browser-frame chrome around a mock-up. The inner area clips, so on a narrow screen the shot crops instead of scrolling the page. */
export function Shot({ url, children, className }: { url: string; children: ReactNode; className?: string }) {
  return (
    <figure className={cn("overflow-hidden rounded-xl border border-border bg-background shadow-2xl shadow-black/50", className)}>
      <figcaption className="flex items-center gap-3 border-b border-border bg-card px-3 py-2">
        <span className="flex gap-1.5" aria-hidden><i className="size-2.5 rounded-full bg-muted-foreground/40" /><i className="size-2.5 rounded-full bg-muted-foreground/40" /><i className="size-2.5 rounded-full bg-muted-foreground/40" /></span>
        <span className="min-w-0 flex-1 truncate rounded-md bg-background px-3 py-0.5 text-center font-mono text-[11px] text-muted-foreground">{url}</span>
        <span className="shrink-0 rounded-full border border-dashed border-border px-2 py-0.5 text-[10px] text-muted-foreground">Sample data</span>
      </figcaption>
      <div className="pointer-events-none select-none p-4 text-left" aria-hidden="true">{children}</div>
    </figure>
  )
}

const Eyebrow = ({ children }: { children: ReactNode }) => <p className="font-display text-xs font-semibold uppercase tracking-widest text-muted-foreground">{children}</p>

function FormBars({ form }: { form: string }) {
  return <span className="flex h-4 items-end gap-0.5">{[...form].map((result, index) => <i key={index} className={cn("w-1 rounded-sm", result === "w" ? "h-4 bg-emerald-500" : "h-2 bg-red-400/70")} />)}</span>
}

/** Home: Squad highlights and the Players table. */
export function HomeShot({ className }: { className?: string }) {
  const highlights = [{ icon: Target, label: "Top Fragger", value: "Player One", note: "274 ACS" }, { icon: Trophy, label: "Winner", value: "Player One", note: "70% Win" }, { icon: TrendingUp, label: "Climber", value: "Player Three", note: "+227 RR" }]
  return (
    <Shot url="fragdex.app/s/sample-squad" className={className}>
      <h3 className="font-display text-2xl font-bold uppercase leading-none">Sample Squad</h3>
      <p className="mb-3 mt-1 text-xs text-muted-foreground">4 Tracked Players · Competitive · V26 · ACT VI</p>
      <div className="mb-3 grid grid-cols-3 gap-2">
        {highlights.map((highlight) => (
          <div key={highlight.label} className="min-w-0 rounded-lg border border-border bg-card p-2">
            <p className="flex items-center gap-1 text-[10px] font-semibold uppercase text-amber-400"><highlight.icon className="size-3 shrink-0" />{highlight.label}</p>
            <p className="truncate font-display text-sm font-semibold">{highlight.value}</p>
            <p className="truncate text-[11px] text-muted-foreground">{highlight.note}</p>
          </div>
        ))}
      </div>
      <div className="overflow-hidden rounded-lg border border-border bg-card text-xs">
        <div className="grid grid-cols-[minmax(0,1fr)_3rem_3rem] gap-2 border-b border-border px-3 py-1.5 text-muted-foreground sm:grid-cols-[minmax(0,1fr)_6rem_3rem_3rem_3rem_4rem]"><span>Player</span><span className="hidden sm:block">Rank</span><span className="text-right">ACS</span><span className="hidden text-right sm:block">K/D</span><span className="text-right">Win%</span><span className="hidden sm:block">Last 10</span></div>
        {players.map((player, rowIndex) => (
          <div key={player.name} className={cn("grid grid-cols-[minmax(0,1fr)_3rem_3rem] items-center gap-2 border-b border-border/60 px-3 py-2 last:border-0 sm:grid-cols-[minmax(0,1fr)_6rem_3rem_3rem_3rem_4rem]", rowIndex === 1 && "bg-primary/10")}>
            <span className="truncate font-medium">{player.name}{rowIndex === 1 && <b className="ml-1.5 rounded bg-primary/20 px-1 text-[10px] text-primary">YOU</b>}</span>
            <span className="hidden sm:block">{player.rank}</span>
            <span className="text-right font-mono">{player.acs}</span>
            <span className="hidden text-right font-mono sm:block">{player.kd}</span>
            <span className="text-right font-mono">{player.win}</span>
            <span className="hidden sm:block"><FormBars form={player.form} /></span>
          </div>
        ))}
      </div>
    </Shot>
  )
}

/** Match detail: the scoreboard for one Match. */
export function MatchShot({ className }: { className?: string }) {
  const team = [{ name: "Player One", agent: "Jett", acs: 299, kda: "18/7/10", adr: 213 }, { name: "Player Two", agent: "Sova", acs: 211, kda: "14/7/5", adr: 119 }, { name: "Player Three", agent: "Cypher", acs: 153, kda: "10/10/5", adr: 94 }]
  return (
    <Shot url="fragdex.app/m/sample-match" className={className}>
      <div className="rounded-lg border border-border bg-card p-3">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-primary">Competitive · Yesterday 22:28 · 23 min</p>
        <p className="font-display text-3xl font-bold uppercase leading-tight"><span className="text-emerald-400">Victory 13</span> <span className="text-foreground">:</span> <span className="text-red-400">4</span> <span className="text-xs text-foreground">Abyss</span></p>
      </div>
      <Eyebrow>Round by round, player by player</Eyebrow>
      <div className="mt-2 overflow-hidden rounded-lg border border-border bg-card text-xs">
        <div className="grid grid-cols-[minmax(0,1fr)_2.5rem_3.5rem] gap-2 border-b border-border px-3 py-1.5 font-display uppercase text-primary sm:grid-cols-[minmax(0,1fr)_2.5rem_4rem_2.5rem]"><span>Your team · 13</span><span className="text-right text-muted-foreground">ACS</span><span className="text-right text-muted-foreground">K/D/A</span><span className="hidden text-right text-muted-foreground sm:block">ADR</span></div>
        {team.map((member, rowIndex) => (
          <div key={member.name} className={cn("grid grid-cols-[minmax(0,1fr)_2.5rem_3.5rem] items-center gap-2 border-b border-border/60 px-3 py-1.5 last:border-0 sm:grid-cols-[minmax(0,1fr)_2.5rem_4rem_2.5rem]", rowIndex === 1 && "bg-primary/10")}>
            <span className="min-w-0 truncate"><b className={cn("font-medium", rowIndex === 1 && "text-primary")}>{member.name}</b> <span className="text-muted-foreground">{member.agent}</span>{rowIndex === 0 && <Crown className="ml-1 inline size-3 text-amber-400" />}</span>
            <span className="text-right font-mono">{member.acs}</span><span className="text-right font-mono">{member.kda}</span><span className="hidden text-right font-mono sm:block">{member.adr}</span>
          </div>
        ))}
      </div>
    </Shot>
  )
}

/** Squad Awards: the trophy cabinet. */
export function AwardsShot({ className }: { className?: string }) {
  const awards = [{ icon: Target, name: "Top Fragger", value: "274" }, { icon: Flame, name: "Damage Dealer", value: "174" }, { icon: Droplet, name: "Opener", value: "3.11" }, { icon: Trophy, name: "Winner", value: "70.5%" }]
  return (
    <Shot url="fragdex.app/s/sample-squad/squad" className={className}>
      <h3 className="font-display text-2xl font-bold uppercase leading-none">Squad</h3>
      <p className="mb-3 mt-1 text-xs text-muted-foreground">Awards: V26 · ACT VI. Records: all-time, Competitive.</p>
      <Eyebrow>Trophy cabinet</Eyebrow>
      <div className="mt-2 rounded-lg border border-amber-400/60 bg-card p-3 text-xs">
        <p className="flex items-center justify-between"><span className="font-display text-base font-semibold">Player One <span className="ml-1 font-sans text-xs text-amber-400"><Crown className="mr-0.5 inline size-3" />Squad MVP</span></span><span className="text-muted-foreground">17 pts</span></p>
        <ul className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1.5">
          {awards.map((award) => <li key={award.name} className="flex items-center justify-between gap-2 text-primary"><span className="flex items-center gap-1.5"><award.icon className="size-3.5" />{award.name}</span><b className="font-mono text-foreground">{award.value}</b></li>)}
        </ul>
        <p className="mt-3 flex justify-between gap-2 border-t border-border pt-2 text-muted-foreground"><span><b className="font-mono text-foreground">43 kills</b> Most kills in a Match</span><span className="hidden sm:block">Lotus</span></p>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-lg border border-border bg-card p-2.5"><p className="flex justify-between font-display text-sm font-semibold">Player Two<span className="font-sans text-xs font-normal text-muted-foreground">9 pts</span></p><p className="mt-1 text-primary">Sharpshooter <b className="font-mono text-foreground">24.8%</b></p></div>
        <div className="rounded-lg border border-border bg-card p-2.5"><p className="flex justify-between font-display text-sm font-semibold">Player Three<span className="font-sans text-xs font-normal text-muted-foreground">7 pts</span></p><p className="mt-1 text-primary">Climber <b className="font-mono text-foreground">+227 RR</b></p></div>
      </div>
    </Shot>
  )
}

/** Compare: stats side by side, the leader in teal. */
export function CompareShot({ className }: { className?: string }) {
  const rows: { stat: string; values: string[]; leader: number }[] = [
    { stat: "Matches", values: ["287", "166", "143"], leader: -1 },
    { stat: "Win%", values: ["50.0%", "58.2%", "49.3%"], leader: 1 },
    { stat: "ACS", values: ["213", "212", "204"], leader: 0 },
    { stat: "K/D", values: ["1.03", "1.02", "1.00"], leader: 0 },
    { stat: "HS%", values: ["25.1%", "13.7%", "24.6%"], leader: 0 },
    { stat: "First Bloods", values: ["422", "254", "190"], leader: 0 },
    { stat: "Clutches won", values: ["26", "7", "26"], leader: 2 },
  ]
  return (
    <Shot url="fragdex.app/s/sample-squad/compare" className={className}>
      <h3 className="mb-1 font-display text-2xl font-bold uppercase leading-none">Compare</h3>
      <p className="mb-3 text-xs text-muted-foreground"><span className="text-primary">Teal</span> leads the stat.</p>
      <div className="overflow-hidden rounded-lg border border-border bg-card text-xs">
        <div className="grid grid-cols-[4.5rem_repeat(3,minmax(0,1fr))] gap-2 border-b border-border px-3 py-2 font-medium sm:grid-cols-[6rem_repeat(3,minmax(0,1fr))]"><span className="text-muted-foreground">Stat</span><span className="truncate">Player One</span><span className="truncate">Player Two</span><span className="truncate">Player Three</span></div>
        {rows.map((row) => (
          <div key={row.stat} className="grid grid-cols-[4.5rem_repeat(3,minmax(0,1fr))] gap-2 border-b border-border/60 px-3 py-1.5 last:border-0 sm:grid-cols-[6rem_repeat(3,minmax(0,1fr))]">
            <span className="truncate text-muted-foreground">{row.stat}</span>
            {row.values.map((value, columnIndex) => <b key={columnIndex} className={cn("font-mono", columnIndex === row.leader && "text-primary")}>{value}</b>)}
          </div>
        ))}
      </div>
    </Shot>
  )
}
