"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { requestSync } from "@/app/actions/sync"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "@/components/ui/popover"
import type { SyncJobRow } from "@/db/sync-status"
import { formatAgo, kindLabel } from "@/lib/sync-chip"

type Props = { chipLabel: string; isActive: boolean; recentJobs: SyncJobRow[]; unresolvedRiotIds: string[]; nowMs: number; squadSlug: string }

export function SyncChip({ chipLabel, isActive, recentJobs, unresolvedRiotIds, nowMs, squadSlug }: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [resultMessage, setResultMessage] = useState("")

  function handleSyncNow() {
    startTransition(async () => {
      const { queued } = await requestSync(squadSlug)
      setResultMessage(queued ? "Sync queued" : "A sync is already queued or running")
      router.refresh()
    })
  }

  return (
    <>
    <span role="status" aria-live="polite" className="sr-only">{chipLabel}</span>
    <Popover>
      <PopoverTrigger
        className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-md px-2 py-1 font-mono text-xs text-muted-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9 md:justify-start"
      >
        <span aria-hidden className={`size-2 rounded-full ${isActive ? "animate-pulse bg-primary" : "bg-muted-foreground"}`} />
        <span className="max-md:sr-only">{chipLabel}</span>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80">
        <PopoverTitle>Recent jobs</PopoverTitle>
        <PopoverDescription className="sr-only">Latest sync and backfill jobs, with a button to sync now.</PopoverDescription>
        {recentJobs.length === 0 ? (
          <p className="text-muted-foreground">No jobs yet</p>
        ) : (
          <ul className="flex flex-col gap-1 font-mono text-xs">
            {recentJobs.map((job) => (
              <li key={job.id} className="flex justify-between gap-2">
                <span>{kindLabel(job.kind)}</span>
                <span className={job.status === "failed" ? "text-destructive" : "text-muted-foreground"}>
                  {job.status}
                  {job.finishedAt != null && ` · ${formatAgo(job.finishedAt, nowMs)}`}
                </span>
              </li>
            ))}
          </ul>
        )}
        {unresolvedRiotIds.length > 0 && (
          <div role="group" aria-label="Unresolved Riot IDs" className="rounded-md border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive">
            <p>Could not find these Riot IDs. Check the spelling in Settings:</p>
            <ul className="mt-1 font-mono">
              {unresolvedRiotIds.map((riotId) => <li key={riotId} className="break-all">{riotId}</li>)}
            </ul>
          </div>
        )}
        <Button size="sm" onClick={handleSyncNow} disabled={isPending}>
          {isPending ? "Queueing…" : "Sync now"}
        </Button>
        <p role="status" aria-live="polite" className="min-h-4 text-xs text-muted-foreground">{resultMessage}</p>
      </PopoverContent>
    </Popover>
    </>
  )
}
