import type { ShellData } from "./shell-data"

/** Stand-in page content under the shell: real Tracked Players as cards and as a wide table (to prove the shell leaves overflow handling to the content). */
export function SampleBody({ data, pageLabel }: { data: ShellData; pageLabel: string }) {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
      <h1 className="font-display text-3xl font-bold">{pageLabel}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{data.squad.name} · {data.entries.length} Tracked Players · sample content, not a page design</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {data.entries.map((entry) => (
          <div key={entry.puuid} className="rounded-lg border border-border bg-card p-4">
            <p className="truncate font-display text-lg font-semibold">{entry.riotId}</p>
            <p className="text-sm text-muted-foreground">{entry.wins}W {entry.losses}L · {entry.winPercent === null ? "no win%" : `${entry.winPercent.toFixed(0)}% win`}</p>
          </div>
        ))}
      </div>
      <div className="mt-6 overflow-x-auto rounded-lg border border-border">
        <table className="w-full min-w-[40rem] text-sm">
          <thead className="bg-muted/50 text-left text-muted-foreground"><tr><th className="px-3 py-2">Player</th><th className="px-3 py-2">W</th><th className="px-3 py-2">L</th><th className="px-3 py-2">Win%</th><th className="px-3 py-2">Last 10</th></tr></thead>
          <tbody>
            {data.entries.map((entry) => (
              <tr key={entry.puuid} className="border-t border-border">
                <td className="px-3 py-2">{entry.riotId}</td><td className="px-3 py-2">{entry.wins}</td><td className="px-3 py-2">{entry.losses}</td>
                <td className="px-3 py-2">{entry.winPercent === null ? "—" : `${entry.winPercent.toFixed(0)}%`}</td><td className="px-3 py-2 font-mono">{entry.lastTen.join(" ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  )
}
