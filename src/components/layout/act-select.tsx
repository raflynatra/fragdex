import { Suspense } from "react"
import { connection } from "next/server"
import { getActLabel } from "@/content/cache"
import { openDatabase } from "@/db/connection"
import { getActSeasonIds } from "@/db/match-filter"
import { ActSelectControl } from "./act-select-control"

async function ActSelectLoader() {
  await connection() // request-time read: no build-time DB dependence
  const { sqlite, db } = openDatabase()
  const options = [
    ...getActSeasonIds(db).map((seasonId) => ({ value: seasonId, label: getActLabel(db, seasonId) ?? seasonId })),
    { value: "all", label: "All-time" },
  ]
  sqlite.close()
  return <ActSelectControl options={options} />
}

export function ActSelect() {
  return (
    <Suspense fallback={<span aria-hidden className="block h-7 w-32 rounded-lg border border-input" />}>
      <ActSelectLoader />
    </Suspense>
  )
}
