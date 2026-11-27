// Reads params per request; nothing to prerender.
export const instant = false;

export default async function ProfilePage(props: PageProps<"/p/[riotId]">) {
  const { riotId } = await props.params;
  return <h1 className="p-6 text-2xl font-semibold">Profile: {decodeURIComponent(riotId)}</h1>;
}
