"use client"

import { useRef, useState, useTransition, type FormEvent } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { REGIONS, validateRiotIdInput } from "@/lib/tracked-player-input"
import { SectionHeading } from "@/components/atoms/section-heading"

const labelClassName = "text-[11px] uppercase tracking-wider text-muted-foreground"

/** `onAdd` resolves to an error message, or null when the add job was queued. */
export function AddPlayerForm({ onAdd, defaultRegion }: { onAdd: (riotId: string, region: string) => Promise<string | null>; defaultRegion: string }) {
  const [riotId, setRiotId] = useState("")
  const [region, setRegion] = useState(defaultRegion)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const inputRef = useRef<HTMLInputElement>(null)

  function failWith(message: string) {
    setError(message)
    inputRef.current?.focus()
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const validated = validateRiotIdInput(riotId)
    if (!validated.ok) return failWith(validated.error)
    startTransition(async () => {
      const addError = await onAdd(validated.value, region)
      if (addError) return failWith(addError)
      setRiotId("")
      inputRef.current?.focus()
    })
  }

  return (
    <div className="rounded-lg border border-border bg-card p-4 lg:sticky lg:top-20">
      <SectionHeading as="h3" id="add-heading" className="mb-3">Add a player</SectionHeading>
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
          {/* two lines reserved: an error never pushes Region and Add down */}
          <div className="min-h-8">
            {error ? (
              <p id="riotid-error" role="alert" className="text-xs text-destructive">{error}</p>
            ) : (
              <p id="riotid-help" className="text-xs text-muted-foreground">Name#Tag, as shown in the Valorant client.</p>
            )}
          </div>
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
