import { eq } from "drizzle-orm"
import { openDatabase } from "@/db/connection"
import { squads } from "@/db/schema"
import { DeleteSquadControl } from "./delete-squad-control"

/** Settings section, last on the page: deleting the Squad. */
export async function DangerZoneSection({ squadId, squadSlug }: { squadId: number; squadSlug: string }) {
  const { sqlite, db } = openDatabase()
  const squad = db.select({ name: squads.name }).from(squads).where(eq(squads.id, squadId)).get()
  sqlite.close()
  return (
    <section aria-labelledby="danger-zone-heading">
      <h2 id="danger-zone-heading" className="font-display text-xl font-semibold uppercase tracking-wider text-destructive">Danger zone</h2>
      <DeleteSquadControl squadSlug={squadSlug} name={squad?.name ?? ""} />
    </section>
  )
}
