import { eq } from "drizzle-orm"
import { openDatabase } from "@/db/connection"
import { squads } from "@/db/schema"
import { SquadProfileForms } from "./squad-profile-forms"
import { SectionHeading } from "@/components/atoms/section-heading"

/** Settings section: rename the Squad and change its URL slug (Owner-only page). */
export async function SquadProfileSection({ squadId, squadSlug }: { squadId: number; squadSlug: string }) {
  const { sqlite, db } = openDatabase()
  const squad = db.select({ name: squads.name }).from(squads).where(eq(squads.id, squadId)).get()
  sqlite.close()
  return (
    <section aria-labelledby="squad-profile-heading">
      <SectionHeading as="h2" id="squad-profile-heading">Squad profile</SectionHeading>
      <SquadProfileForms squadSlug={squadSlug} name={squad?.name ?? ""} />
    </section>
  )
}
