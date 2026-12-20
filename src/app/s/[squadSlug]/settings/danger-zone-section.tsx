import { eq } from "drizzle-orm"
import { openDatabase } from "@/db/connection"
import { squads } from "@/db/schema"
import { DeleteSquadControl } from "./delete-squad-control"
import { SectionHeading } from "@/components/atoms/section-heading"

/** Settings section, last on the page: deleting the Squad. */
export async function DangerZoneSection({ squadId, squadSlug }: { squadId: number; squadSlug: string }) {
  const { sqlite, db } = openDatabase()
  const squad = db.select({ name: squads.name }).from(squads).where(eq(squads.id, squadId)).get()
  sqlite.close()
  return (
    <section aria-labelledby="danger-zone-heading">
      <SectionHeading as="h2" id="danger-zone-heading" className="text-destructive">Danger zone</SectionHeading>
      <DeleteSquadControl squadSlug={squadSlug} name={squad?.name ?? ""} />
    </section>
  )
}
