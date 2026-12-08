"use client"

// Variant B: slide-over drawer opened from the header Admin avatar (see prototype-admin-trigger.tsx).
import { useEffect, useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ProtoAvatar } from "./prototype-avatar"
import { REGIONS, undoLabel, useStubEditor, type SeedPlayer } from "./use-stub-editor"

export function EditorVariantB({ seed, children }: { seed: SeedPlayer[]; children: ReactNode }) {
  const editor = useStubEditor(seed)
  const [isOpen, setIsOpen] = useState(false)
  const [riotId, setRiotId] = useState("")
  const [region, setRegion] = useState("eu")

  useEffect(() => {
    const open = () => setIsOpen(true)
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setIsOpen(false)
    window.addEventListener("proto-open-drawer", open)
    window.addEventListener("keydown", onKey)
    return () => { window.removeEventListener("proto-open-drawer", open); window.removeEventListener("keydown", onKey) }
  }, [])

  const statusText = (status: string, progress: number) =>
    status === "validating" ? "Validating..." : status === "resolving" ? "Resolving..." : status === "backfilling" ? `Backfilling ${Math.round(progress)}%` : null

  return (
    <>
      <p className="-mt-3 mb-4 text-sm text-muted-foreground">Click the Admin avatar in the header to edit the squad.</p>
      {children}
      {isOpen && <div className="fixed inset-0 z-50 bg-black/50" onClick={() => setIsOpen(false)} />}
      <aside aria-label="Edit squad" className={`fixed inset-y-0 right-0 z-50 flex w-full max-w-sm flex-col border-l border-border bg-card shadow-2xl transition-transform ${isOpen ? "translate-x-0" : "translate-x-full"}`}>
        <div className="flex items-center justify-between border-b border-border p-4">
          <h2 className="font-display text-lg font-semibold uppercase tracking-wider">Edit squad</h2>
          <Button size="sm" variant="ghost" onClick={() => setIsOpen(false)}>Close</Button>
        </div>
        <ul className="flex-1 divide-y divide-border overflow-y-auto">
          {editor.players.length === 0 && <li className="p-6 text-sm text-muted-foreground">No Tracked Player yet. Add one below.</li>}
          {editor.players.map((player) => (
            <li key={player.id} className={`flex items-center gap-3 px-4 py-3 ${player.status === "removed" ? "opacity-50" : ""}`}>
              <ProtoAvatar name={player.riotId} isAdmin={player.isAdmin} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{player.riotId}</p>
                <p className="text-xs text-muted-foreground">{player.region.toUpperCase()}{player.isAdmin && " · admin"}{statusText(player.status, player.progress) && ` · ${statusText(player.status, player.progress)}`}</p>
              </div>
              {player.status === "removed" ? (
                <Button size="xs" variant="outline" onClick={() => editor.undoRemove(player.id)}>{undoLabel(player, editor.now)}</Button>
              ) : (
                <>
                  {player.status === "active" && !player.isAdmin && <Button size="xs" variant="ghost" onClick={() => editor.setAdmin(player.id)}>Admin</Button>}
                  <Button size="xs" variant="destructive" aria-label={`Remove ${player.riotId}`} onClick={() => editor.removePlayer(player.id)}>x</Button>
                </>
              )}
            </li>
          ))}
        </ul>
        <form className="space-y-2 border-t border-border bg-muted/30 p-4" onSubmit={(event) => { event.preventDefault(); if (editor.addPlayer(riotId, region)) setRiotId("") }}>
          {editor.error && <p role="alert" className="text-sm text-destructive">{editor.error}</p>}
          <div className="flex gap-2">
            <Input aria-label="Riot ID" placeholder="Name#Tag" value={riotId} onChange={(event) => setRiotId(event.target.value)} />
            <select aria-label="Region" value={region} onChange={(event) => setRegion(event.target.value)} className="h-8 rounded-lg border border-input bg-background px-2 text-sm">
              {REGIONS.map((regionOption) => <option key={regionOption} value={regionOption}>{regionOption.toUpperCase()}</option>)}
            </select>
          </div>
          <Button type="submit" className="w-full">Add player</Button>
        </form>
      </aside>
    </>
  )
}
