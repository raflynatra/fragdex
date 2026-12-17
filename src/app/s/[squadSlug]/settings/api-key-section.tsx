import { openDatabase } from "@/db/connection"
import { getSquadApiKeyView } from "@/db/squad-api-keys"
import { ApiKeyEditor } from "./api-key-editor"

/** Settings section: the Squad's own HenrikDev API Key. Only the last four characters and the status reach the browser. */
export async function ApiKeySection({ squadId, squadSlug }: { squadId: number; squadSlug: string }) {
  const { sqlite, db } = openDatabase()
  const keyView = getSquadApiKeyView(db, squadId)
  sqlite.close()
  return (
    <section aria-labelledby="api-key-heading">
      <h2 id="api-key-heading" className="font-display text-xl font-semibold uppercase tracking-wider">API Key</h2>
      <ApiKeyEditor squadSlug={squadSlug} keyView={keyView} />
    </section>
  )
}
