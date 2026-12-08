"use client"

import { useRef, useState, type FormEvent } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

export const REGIONS = [
  { value: "ap", label: "AP · Asia Pacific" },
  { value: "eu", label: "EU · Europe" },
  { value: "na", label: "NA · North America" },
  { value: "kr", label: "KR · Korea" },
  { value: "latam", label: "LATAM · Latin America" },
  { value: "br", label: "BR · Brazil" },
]

const RIOT_ID_PATTERN = /^.{3,16}#[A-Za-z0-9]{3,5}$/
const labelClassName = "text-[11px] uppercase tracking-wider text-muted-foreground"

export function AddPlayerForm({ onAdd }: { onAdd: (riotId: string, region: string) => string | null }) {
  const [riotId, setRiotId] = useState("")
  const [region, setRegion] = useState("eu")
  const [error, setError] = useState<string | null>(null)
  const [isPending, setIsPending] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = riotId.trim()
    if (!trimmed) return setError("Enter a Riot ID, like Name#1234.")
    if (!RIOT_ID_PATTERN.test(trimmed)) return setError("Use the format Name#Tag: a 3 to 16 character name, then #, then a 3 to 5 character tag.")
    setIsPending(true)
    // simulated round trip; the real write API does not exist yet
    setTimeout(() => {
      const addError = onAdd(trimmed, region)
      setIsPending(false)
      if (addError) return setError(addError)
      setRiotId("")
      inputRef.current?.focus()
    }, 500)
  }

  return (
    <div className="rounded-lg border border-border bg-card p-4 lg:sticky lg:top-20">
      <h2 id="add-heading" className="mb-3 font-display text-lg font-semibold uppercase tracking-wider">Add a player</h2>
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="riotid" className={labelClassName}>Riot ID</label>
          <Input
            ref={inputRef}
            id="riotid"
            value={riotId}
            onChange={(event) => { setRiotId(event.target.value); setError(null) }}
            placeholder="Name#Tag"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "riotid-error" : "riotid-help"}
          />
          {error ? (
            <p id="riotid-error" role="alert" className="text-xs text-destructive">{error}</p>
          ) : (
            <p id="riotid-help" className="text-xs text-muted-foreground">Name#Tag, as shown in the Valorant client.</p>
          )}
        </div>
        <div className="space-y-1.5">
          <label htmlFor="region" className={labelClassName}>Region</label>
          <Select value={region} onValueChange={(nextRegion) => nextRegion && setRegion(nextRegion)} items={REGIONS}>
            <SelectTrigger id="region" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {REGIONS.map((regionOption) => (
                <SelectItem key={regionOption.value} value={regionOption.value}>{regionOption.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button type="submit" className="w-full" disabled={isPending}>{isPending ? "Adding…" : "Add player"}</Button>
        <p className="text-xs text-muted-foreground">Adding starts a Backfill of this player&apos;s Matches. Progress also shows in the sync chip.</p>
      </form>
    </div>
  )
}
