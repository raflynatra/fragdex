import { redirect } from "next/navigation"

// Reads params per request; nothing to prerender.
export const instant = false;

/** `/p/[riotId]` has no content of its own: the default tab is Overview (query params are kept). */
export default async function ProfileIndexPage(props: PageProps<"/p/[riotId]">) {
  const { riotId } = await props.params;
  const query = new URLSearchParams()
  for (const [paramName, paramValue] of Object.entries(await props.searchParams)) {
    if (typeof paramValue === "string") query.set(paramName, paramValue)
  }
  redirect(`/p/${riotId}/overview${query.size ? `?${query}` : ""}`)
}
