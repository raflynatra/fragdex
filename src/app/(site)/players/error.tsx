"use client"

import { ErrorBox } from "@/components/layout/state-box"

export default function PlayersError({ retry }: { error: Error; retry: () => void }) {
  return (
    <div className="p-6">
      <ErrorBox onRetry={retry} />
    </div>
  )
}
