import { redirect } from "next/navigation"
import { requireSquadAccess } from "@/lib/squad-access"
import { squadHref } from "@/lib/act-filter"

// Reads params per request; nothing to prerender.
export const instant = false;

/** `/s/[squadSlug]/p/[riotId]` has no content of its own: the default tab is Overview (query params are kept). */
export default async function ProfileIndexPage(props: PageProps<"/s/[squadSlug]/p/[riotId]">) {
  const { squadSlug, riotId } = await props.params;
  await requireSquadAccess(squadSlug)
  const query = new URLSearchParams()
  for (const [paramName, paramValue] of Object.entries(await props.searchParams)) {
    if (typeof paramValue === "string") query.set(paramName, paramValue)
  }
  redirect(`${squadHref(squadSlug)}/p/${riotId}/overview${query.size ? `?${query}` : ""}`)
}
