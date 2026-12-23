"use client"

import { useRef, useState, useTransition, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { removeApiKey, saveApiKey } from "@/app/actions/api-keys"
import { StatusPill } from "@/components/atoms/pills"
import { Button } from "@/components/ui/button"
import { destructiveConfirmClassName, destructiveTriggerClassName } from "@/components/atoms/destructive-style"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "@/components/ui/popover"
// The shape of getSquadApiKeyView (db modules stay out of client files); only the last four characters and the status.
type SquadApiKeyView = { last4: string; status: "checking" | "valid" | "invalid"; lastError: string | null; checkedAt: number | null }

const SERVER_ERROR = "Something went wrong. Try again."

const statusPillProps = { checking: { tone: "active", label: "Checking…" }, valid: { tone: "good", label: "Valid" }, invalid: { tone: "bad", label: "Invalid" } } as const

/** The status refreshes by itself while "checking": the chrome's LiveRefresh sees the verify_key job finish. */
function KeyStatus({ keyView }: { keyView: SquadApiKeyView }) {
  const { tone, label } = statusPillProps[keyView.status]
  return (
    <p role="status" aria-live="polite" data-testid="api-key-status" className="flex flex-wrap items-center gap-2 text-sm">
      <StatusPill tone={tone}>{label}</StatusPill>
      {keyView.status === "invalid" && keyView.lastError && <span className="text-destructive">{keyView.lastError}</span>}
    </p>
  )
}

export function ApiKeyEditor({ squadSlug, keyView }: { squadSlug: string; keyView: SquadApiKeyView | null }) {
  const router = useRouter()
  const [draftKey, setDraftKey] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [announcement, setAnnouncement] = useState("")
  const [isConfirmOpen, setIsConfirmOpen] = useState(false)
  const [isPending, startTransition] = useTransition()
  const inputRef = useRef<HTMLInputElement>(null)

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    startTransition(async () => {
      try {
        const result = await saveApiKey(squadSlug, draftKey)
        setDraftKey("") // never kept after the submit
        if (result.ok) {
          setError(null)
          setAnnouncement("API Key saved. Checking it now.")
          router.refresh()
        } else {
          setError(result.error)
        }
      } catch {
        setDraftKey("")
        setError(SERVER_ERROR)
      }
      inputRef.current?.focus()
    })
  }

  function handleRemove() {
    setIsConfirmOpen(false)
    startTransition(async () => {
      try {
        await removeApiKey(squadSlug)
        setError(null)
        setAnnouncement("API Key removed.")
        router.refresh()
      } catch {
        setError(SERVER_ERROR)
      }
      inputRef.current?.focus()
    })
  }

  return (
    <div className="mt-3 max-w-xl space-y-4 rounded-lg border border-border bg-card p-4">
      <p role="status" aria-live="polite" className="sr-only">{announcement}</p>
      {keyView ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-mono text-sm">
            <span aria-label={`Saved key ending in ${keyView.last4}`}>{"••••••••" + keyView.last4}</span>
          </p>
          <KeyStatus keyView={keyView} />
          <Popover open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
            <PopoverTrigger render={<Button variant="outline" disabled={isPending} className={destructiveTriggerClassName} />}>
              Remove key
            </PopoverTrigger>
            <PopoverContent align="end" className="w-72">
              <PopoverTitle>Remove the API Key?</PopoverTitle>
              <PopoverDescription>Syncs stop for this Squad unless another Squad&apos;s valid key covers its players.</PopoverDescription>
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="outline" autoFocus onClick={() => setIsConfirmOpen(false)}>Cancel</Button>
                <Button size="sm" variant="outline" className={destructiveConfirmClassName} onClick={handleRemove}>Remove</Button>
              </div>
            </PopoverContent>
          </Popover>
        </div>
      ) : (
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <StatusPill>No key</StatusPill>
          This Squad can&apos;t sync or add players until you save one.
        </p>
      )}
      <form onSubmit={handleSave} noValidate className="space-y-2">
        <label htmlFor="api-key-input" className="text-[11px] uppercase tracking-wider text-muted-foreground">
          {keyView ? "Replace API Key" : "HenrikDev API Key"}
        </label>
        <div className="flex gap-2">
          <Input
            ref={inputRef}
            id="api-key-input"
            type="password"
            value={draftKey}
            onChange={(event) => { setDraftKey(event.target.value); setError(null) }}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "api-key-error api-key-hint" : "api-key-hint"}
          />
          <Button type="submit" disabled={isPending}>{keyView ? "Replace" : "Save"}</Button>
        </div>
        {error && <p id="api-key-error" role="alert" className="text-xs text-destructive">{error}</p>}
        <p id="api-key-hint" className="text-xs text-muted-foreground">Stored encrypted. Only the last four characters are ever shown.</p>
      </form>
    </div>
  )
}
