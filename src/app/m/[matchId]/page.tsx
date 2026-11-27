// Reads params per request; nothing to prerender.
export const instant = false;

export default async function MatchPage(props: PageProps<"/m/[matchId]">) {
  const { matchId } = await props.params;
  return <h1 className="p-6 text-2xl font-semibold">Match: {matchId}</h1>;
}
