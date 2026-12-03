import { Suspense } from "react"
import { connection } from "next/server"
import { openDatabase } from "@/db/connection"
import { getPlayedModes } from "@/db/modes"
import { ModeSelectControl } from "./mode-select-control"

async function ModeSelectLoader() {
  await connection() // request-time read: no build-time DB dependence
  const { sqlite, db } = openDatabase()
  const options = getPlayedModes(db)
  sqlite.close()
  return <ModeSelectControl options={options} />
}

export function ModeSelect() {
  return (
    <Suspense fallback={<span aria-hidden className="block h-7 w-32 rounded-lg border border-input" />}>
      <ModeSelectLoader />
    </Suspense>
  )
}
