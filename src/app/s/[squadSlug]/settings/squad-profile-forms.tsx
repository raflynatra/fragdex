"use client"

import { useRef, useState, useTransition, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { changeSquadSlug, renameSquad } from "@/app/actions/squad-profile"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

const SERVER_ERROR = "Something went wrong. Try again."

type Props = { squadSlug: string; name: string }

export function SquadProfileForms({ squadSlug, name }: Props) {
  const router = useRouter()
  const [draftName, setDraftName] = useState(name)
  const [draftSlug, setDraftSlug] = useState(squadSlug)
  const [nameError, setNameError] = useState<string | null>(null)
  const [slugError, setSlugError] = useState<string | null>(null)
  const [announcement, setAnnouncement] = useState("")
  const [isPending, startTransition] = useTransition()
  const nameInputRef = useRef<HTMLInputElement>(null)
  const slugInputRef = useRef<HTMLInputElement>(null)

  function handleRename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    startTransition(async () => {
      try {
        const result = await renameSquad(squadSlug, draftName)
        if (result.ok) {
          setNameError(null)
          setAnnouncement("Squad name saved.")
          router.refresh()
        } else {
          setNameError(result.error)
        }
      } catch {
        setNameError(SERVER_ERROR)
      }
      nameInputRef.current?.focus()
    })
  }

  function handleChangeSlug(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    startTransition(async () => {
      try {
        const result = await changeSquadSlug(squadSlug, draftSlug)
        if (result.ok) {
          setSlugError(null)
          setAnnouncement("Squad URL saved.")
          router.replace(`/s/${result.slug}/settings?tab=squad`)
          return
        }
        setSlugError(result.error)
      } catch {
        setSlugError(SERVER_ERROR)
      }
      slugInputRef.current?.focus()
    })
  }

  return (
    <div className="mt-3 max-w-xl space-y-4 rounded-lg border border-border bg-card p-4">
      <p role="status" aria-live="polite" className="sr-only">{announcement}</p>
      <form onSubmit={handleRename} noValidate className="space-y-2">
        <label htmlFor="squad-name-input" className="text-[11px] uppercase tracking-wider text-muted-foreground">Squad name</label>
        <div className="flex gap-2">
          <Input
            ref={nameInputRef}
            id="squad-name-input"
            value={draftName}
            onChange={(event) => { setDraftName(event.target.value); setNameError(null) }}
            autoComplete="off"
            aria-invalid={nameError ? true : undefined}
            aria-describedby={nameError ? "squad-name-error" : undefined}
          />
          <Button type="submit" disabled={isPending}>Save name</Button>
        </div>
        {nameError && <p id="squad-name-error" role="alert" className="text-xs text-destructive">{nameError}</p>}
      </form>
      <form onSubmit={handleChangeSlug} noValidate className="space-y-2">
        <label htmlFor="squad-slug-input" className="text-[11px] uppercase tracking-wider text-muted-foreground">Squad URL</label>
        <div className="flex items-center gap-2">
          <span aria-hidden className="font-mono text-sm text-muted-foreground">/s/</span>
          <Input
            ref={slugInputRef}
            id="squad-slug-input"
            value={draftSlug}
            onChange={(event) => { setDraftSlug(event.target.value); setSlugError(null) }}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={slugError ? true : undefined}
            aria-describedby={slugError ? "squad-slug-error" : undefined}
          />
          <Button type="submit" disabled={isPending}>Save URL</Button>
        </div>
        {slugError && <p id="squad-slug-error" role="alert" className="text-xs text-destructive">{slugError}</p>}
        <p className="text-xs text-muted-foreground">The old URL stops working right away.</p>
      </form>
    </div>
  )
}
