"use client"

import { useId, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { createSquad } from "@/app/actions/squads"
import { Button } from "@/components/ui/button"
import { MAX_SQUAD_NAME_LENGTH } from "@/db/squads"
import { Input } from "@/components/ui/input"

/** Name input for a new Squad; on success the new Owner lands on its Settings (`?tab=api-key` prompts for an API Key). */
export function CreateSquadForm() {
  const router = useRouter()
  const [name, setName] = useState("")
  const [error, setError] = useState<string | null>(null)
  const reasonId = useId()
  const [isPending, startTransition] = useTransition()
  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    startTransition(async () => {
      try {
        const result = await createSquad(name)
        if (result.ok) router.push(`/s/${encodeURIComponent(result.slug)}/settings?tab=api-key&new=1`)
        else setError(result.error)
      } catch {
        setError("Couldn't create the Squad. Try again")
      }
    })
  }
  return (
    <form onSubmit={submit} className="space-y-2">
      <label htmlFor="squad-name" className="block text-sm font-medium">Squad name</label>
      <div className="flex flex-wrap gap-2">
        <Input id="squad-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={MAX_SQUAD_NAME_LENGTH}
          placeholder="e.g. Friday Five" className="h-11 min-w-0 flex-1 sm:h-8" aria-invalid={error ? true : undefined} />
        <Button type="submit" disabled={isPending || !name.trim()} aria-describedby={name.trim() ? undefined : reasonId} className="h-11 sm:h-8">Create Squad</Button>
      </div>
      {!name.trim() && <p id={reasonId} className="text-xs text-muted-foreground">Enter a Squad name to create it.</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </form>
  )
}
