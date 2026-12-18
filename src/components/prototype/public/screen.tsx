import Link from "next/link"
import type { ReactNode } from "react"
import { buttonVariants } from "@/components/ui/button"
import type { PublicData, PublicPageKey } from "./data"
import { CreateSquadMock, JoinButton, ProviderButtons } from "./parts"

export type Screen = {
  signedIn: boolean
  eyebrow: string
  title: string
  lead?: string
  errorCode?: string | null
  facts?: { label: string; value: string }[]
  chips?: string[]
  squads?: { name: string; href: string; role: "owner" | "member"; isSample?: boolean }[]
  actions?: ReactNode
  footnote?: string
  isDanger?: boolean
}

export type PublicQuery = { page: PublicPageKey; state: string; v: string }

/**
 * One content model per page and state; the variants only decide how it is laid out.
 * Landing is the signed-in Squad picker (a signed-out visitor never sees `/`: they are sent to sign-in and back).
 */
export function buildScreen({ page, state, v }: PublicQuery, data: PublicData): Screen {
  const { invite, shell } = data
  const facts = [{ label: "Members", value: String(invite.memberCount) }, { label: "Tracked Players", value: String(invite.trackedCount) }, { label: "Owner", value: invite.ownerName }]
  const squads = shell.squads.map((squad) => ({ name: squad.name, href: `/s/${squad.slug}`, role: squad.role, isSample: squad.isSample }))
  const openSquad = <Link href={`/s/${shell.squad.slug}`} className={buttonVariants({ className: "h-11 w-full text-base" })}>Open {invite.name}</Link>

  if (page === "landing") {
    if (state === "one") return { signedIn: true, eyebrow: "Welcome back", title: `Taking you to ${shell.squad.name}`, lead: "With one Squad, / goes straight to its Home. This is the half-second a User sees.", actions: openSquad }
    if (state === "none") return { signedIn: true, eyebrow: "Your Squads", title: "You are not in a Squad yet", lead: "Ask a friend for an Invite Link to join theirs." }
    if (state === "creator") return { signedIn: true, eyebrow: "Your Squads", title: "Create a Squad", lead: "You are a Creator. Name it now; you add players and an API Key in Settings next.", actions: <CreateSquadMock /> }
    return { signedIn: true, eyebrow: "Your Squads", title: "Pick a Squad", lead: `Signed in as ${shell.user.name}.`, squads }
  }

  if (page === "sign-in") {
    const base: Screen = { signedIn: false, eyebrow: "Welcome", title: "Sign in", lead: "Valorant squad stats, for your Squad only.", actions: <ProviderButtons initialPending={state === "redirecting" ? "discord" : null} />, footnote: "Discord and Google accounts with the same verified email reach the same account." }
    if (state === "invite" && v === "d") return { ...base, eyebrow: "Invite Link", title: `Sign in to join ${invite.name}`, lead: "You will join the Squad straight after signing in." }
    if (state === "invite") return { ...base, eyebrow: "Invite Link", title: `Sign in to join ${invite.name}`, lead: "You will join the Squad straight after signing in." , chips: invite.riotIds }
    if (state === "error") return { ...base, errorCode: "email_not_verified" }
    return base
  }

  if (state === "signed-out" && v === "d") return { signedIn: false, eyebrow: "Invite Link", title: `Sign in to join ${invite.name}`, lead: "Sign in first; you will be joined and land on the Squad Home.", actions: <ProviderButtons /> }
  if (state === "signed-out") return { signedIn: false, eyebrow: `${invite.ownerName} invited you`, title: `Join ${invite.name}`, lead: "Sign in first; you will be joined and land on the Squad Home.", facts, chips: invite.riotIds, actions: <ProviderButtons /> }
  if (state === "member") return { signedIn: true, eyebrow: "Invite Link", title: `You are already in ${invite.name}`, lead: "Nothing to do. The real page sends you to the Squad Home at once.", facts, actions: openSquad }
  if (state === "invalid") return { signedIn: true, eyebrow: "Invite Link", title: "This invite is no longer valid", lead: "It was revoked or never existed. Ask the Squad Owner for a new Invite Link.", isDanger: true, actions: <Link href={"/prototype/public?page=landing&state=many"} className={buttonVariants({ variant: "outline", className: "h-11 w-full text-base" })}>Go to your Squads</Link> }
  return { signedIn: true, eyebrow: `${invite.ownerName} invited you`, title: `Join ${invite.name}`, lead: `Joining as ${shell.user.name}. You become a Member and land on the Squad Home.`, facts, chips: invite.riotIds, actions: <JoinButton squadName={invite.name} initialJoining={state === "joining"} /> }
}
