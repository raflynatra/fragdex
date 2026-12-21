"use client"

import { useState, useTransition, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { deleteSquad } from "@/app/actions/squad-profile"
import { Button } from "@/components/ui/button"
import { destructiveConfirmClassName, destructiveTriggerClassName } from "@/components/atoms/destructive-style"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "@/components/ui/popover"

const SERVER_ERROR = "Something went wrong. Try again."

export function DeleteSquadControl({ squadSlug, name }: { squadSlug: string; name: string }) {
  const router = useRouter()
  const [isOpen, setIsOpen] = useState(false)
  const [typedName, setTypedName] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleOpenChange(nextOpen: boolean) {
    setIsOpen(nextOpen)
    setTypedName("")
    setError(null)
  }

  function handleDelete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    startTransition(async () => {
      try {
        const result = await deleteSquad(squadSlug, typedName)
        if (result.ok) {
          router.replace("/") // the Owner has lost access; the worker finishes the deletion shortly
          return
        }
        setError(result.error)
      } catch {
        setError(SERVER_ERROR)
      }
    })
  }

  return (
    <div className="mt-3 flex max-w-xl flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-card p-4">
      <p className="text-sm text-muted-foreground">Removes the Squad&apos;s members, API Key and invite. Its players follow the normal removal rule.</p>
      <Popover open={isOpen} onOpenChange={handleOpenChange}>
        <PopoverTrigger render={<Button variant="outline" className={destructiveTriggerClassName} />}>
          Delete Squad
        </PopoverTrigger>
        <PopoverContent align="end" className="w-80">
          <form onSubmit={handleDelete} noValidate className="space-y-2">
            <PopoverTitle>Delete {name}?</PopoverTitle>
            <PopoverDescription>This cannot be undone. Type the Squad&apos;s name exactly to confirm.</PopoverDescription>
            <label htmlFor="delete-squad-confirm" className="sr-only">Squad name to confirm</label>
            <Input
              id="delete-squad-confirm"
              autoFocus
              autoComplete="off"
              value={typedName}
              onChange={(event) => { setTypedName(event.target.value); setError(null) }}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "delete-squad-error" : undefined}
            />
            {error && <p id="delete-squad-error" role="alert" className="text-xs text-destructive">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => handleOpenChange(false)}>Cancel</Button>
              <Button type="submit" size="sm" variant="outline" className={destructiveConfirmClassName} disabled={typedName !== name || isPending}>Delete this Squad</Button>
            </div>
          </form>
        </PopoverContent>
      </Popover>
    </div>
  )
}
