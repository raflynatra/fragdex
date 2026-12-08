"use client"

// Variant A: manage mode on the Home player directory itself.
import { useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ProtoAvatar } from "./prototype-avatar"
import { REGIONS, undoLabel, useStubEditor, type SeedPlayer } from "./use-stub-editor"

export function EditorVariantA({ seed, children }: { seed: SeedPlayer[]; children: ReactNode }) {
  const editor = useStubEditor(seed)
  const [isManaging, setIsManaging] = useState(false)
  const [isAdding, setIsAdding] = useState(false)
  const [riotId, setRiotId] = useState("")
  const [region, setRegion] = useState("eu")
  const visiblePlayers = editor.players

  return (
    <div>
      <div className="-mt-3 mb-4 flex items-center justify-end">
        <Button variant={isManaging ? "default" : "outline"} size="sm" onClick={() => { setIsManaging(!isManaging); setIsAdding(false); editor.setError(null) }}>
          {isManaging ? "Done" : "Manage"}
        </Button>
      </div>
      {editor.error && <p role="alert" className="mb-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{editor.error}</p>}
      {!isManaging ? children : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {visiblePlayers.map((player) => (
            <li key={player.id} className={`rounded-lg border border-dashed border-border bg-card p-4 ${player.status === "removed" ? "opacity-50" : ""} ${player.isAdmin ? "sm:col-span-2" : ""}`}>
              <div className="flex items-center gap-2">
                <ProtoAvatar name={player.riotId} isAdmin={player.isAdmin} />
                <div className="min-w-0">
                  <p className="truncate font-display text-lg font-semibold">{player.riotId}{player.isAdmin && <span className="ml-2 text-sm text-primary">Admin</span>}</p>
                  <p className="text-xs text-muted-foreground">
                    {player.region.toUpperCase()} · {player.status === "validating" ? "Validating..." : player.status === "resolving" ? "Resolving Riot ID..." : player.status === "backfilling" ? `Backfilling ${Math.round(player.progress)}%` : player.status === "removed" ? "Removed" : "Active"}
                  </p>
                </div>
              </div>
              {player.status === "backfilling" && <div className="mt-3 h-1 rounded-full bg-muted"><div className="h-1 rounded-full bg-primary" style={{ width: `${player.progress}%` }} /></div>}
              <div className="mt-3 flex gap-2">
                {player.status === "removed" ? (
                  <Button size="sm" variant="outline" onClick={() => editor.undoRemove(player.id)}>{undoLabel(player, editor.now)}</Button>
                ) : (
                  <>
                    {player.status === "active" && !player.isAdmin && <Button size="sm" variant="ghost" onClick={() => editor.setAdmin(player.id)}>Make admin</Button>}
                    <Button size="sm" variant="destructive" onClick={() => editor.removePlayer(player.id)}>Remove</Button>
                  </>
                )}
              </div>
            </li>
          ))}
          <li className="rounded-lg border border-dashed border-primary/50 p-4">
            {!isAdding ? (
              <button type="button" onClick={() => setIsAdding(true)} className="flex h-full min-h-24 w-full items-center justify-center rounded-md font-display text-lg text-primary outline-none focus-visible:ring-2 focus-visible:ring-ring">
                + Add player
              </button>
            ) : (
              <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); if (editor.addPlayer(riotId, region)) { setRiotId(""); setIsAdding(false) } }}>
                <Input autoFocus aria-label="Riot ID" placeholder="Name#Tag" value={riotId} onChange={(event) => setRiotId(event.target.value)} />
                <Select value={region} onValueChange={(nextRegion) => nextRegion && setRegion(nextRegion)}>
                  <SelectTrigger size="sm" aria-label="Region"><SelectValue /></SelectTrigger>
                  <SelectContent>{REGIONS.map((regionOption) => <SelectItem key={regionOption} value={regionOption}>{regionOption.toUpperCase()}</SelectItem>)}</SelectContent>
                </Select>
                <div className="flex gap-2">
                  <Button type="submit" size="sm">Add</Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setIsAdding(false)}>Cancel</Button>
                </div>
              </form>
            )}
          </li>
          {visiblePlayers.length === 0 && <li className="text-sm text-muted-foreground sm:col-span-2 lg:col-span-3">No Tracked Player yet. Add a Riot ID to start.</li>}
        </ul>
      )}
    </div>
  )
}
