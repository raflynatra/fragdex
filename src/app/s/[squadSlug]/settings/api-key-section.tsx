import { openDatabase } from "@/db/connection"
import { getSquadApiKeyView } from "@/db/squad-api-keys"
import { ApiKeyEditor } from "./api-key-editor"
import { SectionHeading } from "@/components/atoms/section-heading"

/** Settings section: the Squad's own HenrikDev API Key. Only the last four characters and the status reach the browser. */
export async function ApiKeySection({ squadId, squadSlug }: { squadId: number; squadSlug: string }) {
  const { sqlite, db } = openDatabase()
  const keyView = getSquadApiKeyView(db, squadId)
  sqlite.close()
  return (
    <section aria-labelledby="api-key-heading">
      <SectionHeading as="h2" id="api-key-heading">API Key</SectionHeading>
      <ApiKeyEditor squadSlug={squadSlug} keyView={keyView} />
    </section>
  )
}
