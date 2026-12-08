"use client"

// Variant C: dedicated management table section on Home.
import { useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ProtoAvatar } from "./prototype-avatar"
import { REGIONS, undoLabel, useStubEditor, type SeedPlayer } from "./use-stub-editor"

export function EditorVariantC({ seed, children }: { seed: SeedPlayer[]; children: ReactNode }) {
  const editor = useStubEditor(seed)
  const [riotId, setRiotId] = useState("")
  const [region, setRegion] = useState("eu")

  return (
    <>
      <section aria-label="Manage players" className="mb-8 rounded-lg border border-border bg-card">
        <form className="flex flex-wrap items-center gap-2 border-b border-border p-4" onSubmit={(event) => { event.preventDefault(); if (editor.addPlayer(riotId, region)) setRiotId("") }}>
          <h2 className="mr-auto font-display text-lg font-semibold uppercase tracking-wider">Players</h2>
          <Input className="w-56" aria-label="Riot ID" placeholder="Name#Tag" value={riotId} onChange={(event) => setRiotId(event.target.value)} />
          <select aria-label="Region" value={region} onChange={(event) => setRegion(event.target.value)} className="h-8 rounded-lg border border-input bg-background px-2 text-sm">
            {REGIONS.map((regionOption) => <option key={regionOption} value={regionOption}>{regionOption.toUpperCase()}</option>)}
          </select>
          <Button type="submit">Add</Button>
          {editor.error && <p role="alert" className="w-full text-sm text-destructive">{editor.error}</p>}
        </form>
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-muted-foreground">
            <tr><th className="p-3 pl-4">Admin</th><th className="p-3">Riot ID</th><th className="p-3">Region</th><th className="p-3">Status</th><th className="p-3 pr-4 text-right">Action</th></tr>
          </thead>
          <tbody className="divide-y divide-border">
            {editor.players.length === 0 && <tr><td colSpan={5} className="p-6 text-muted-foreground">No Tracked Player yet. Add a Riot ID above.</td></tr>}
            {editor.players.map((player) => (
              <tr key={player.id} className={player.status === "removed" ? "opacity-50" : ""}>
                <td className="p-3 pl-4">
                  <input type="radio" name="admin" aria-label={`Make ${player.riotId} admin`} checked={player.isAdmin} disabled={player.status !== "active"} onChange={() => editor.setAdmin(player.id)} className="accent-primary" />
                </td>
                <td className="p-3"><span className="flex items-center gap-2"><ProtoAvatar name={player.riotId} isAdmin={player.isAdmin} />{player.riotId}</span></td>
                <td className="p-3 font-mono">{player.region.toUpperCase()}</td>
                <td className="p-3">
                  {player.status === "backfilling" ? (
                    <span className="flex items-center gap-2 text-primary">Backfilling {Math.round(player.progress)}%<span className="h-1 w-20 rounded-full bg-muted"><span className="block h-1 rounded-full bg-primary" style={{ width: `${player.progress}%` }} /></span></span>
                  ) : player.status === "active" ? <span className="text-primary">active</span>
                    : player.status === "removed" ? <span className="text-muted-foreground">removed</span>
                    : <span className="text-muted-foreground">{player.status === "validating" ? "validating..." : "unresolved (resolving...)"}</span>}
                </td>
                <td className="p-3 pr-4 text-right">
                  {player.status === "removed" ? <Button size="sm" variant="outline" onClick={() => editor.undoRemove(player.id)}>{undoLabel(player, editor.now)}</Button>
                    : <Button size="sm" variant="destructive" onClick={() => editor.removePlayer(player.id)}>Remove</Button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {children}
    </>
  )
}
