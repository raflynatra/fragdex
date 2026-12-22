import { Suspense } from "react"
import Link from "next/link"
import { redirect } from "next/navigation"
import { openDatabase } from "@/db/connection"
import { joinByInvite, readPlayerInvite } from "@/db/invites"
import { buttonVariants } from "@/components/ui/button"
import { PublicScreen } from "@/components/public/public-screen"
import { requireUser } from "@/lib/session"
import { AcceptInvite } from "./accept-invite"

const unchangedReasons = {
  owner: "You're the Owner of this Squad, so this link changed nothing. It's still unused: send it to the person it's for. To link yourself, use Settings.",
  "linked-elsewhere": "You're already linked to another player in this Squad, so this link changed nothing. It's still unused.",
}

/**
 * A group link joins the signed-in User on render and lands them on the Squad Home (a signed-out visitor is sent to sign-in and back here by
 * `requireUser`). A personal link is only read here; `AcceptInvite` uses it from the open page, so fetching this URL never spends it.
 * The token is never logged.
 */
async function Join({ params }: { params: PageProps<"/invite/[token]">["params"] }) {
  const { token } = await params
  const user = await requireUser()
  const { sqlite, db } = openDatabase()
  const { groupResult, personalInvite } = (() => {
    try {
      const joinResult = joinByInvite(db, user.id, token)
      return { groupResult: joinResult, personalInvite: joinResult.status === "invalid" ? readPlayerInvite(db, user.id, token) : null }
    } finally {
      sqlite.close()
    }
  })()
  if (groupResult.status !== "invalid") redirect(`/s/${groupResult.slug}`)
  if (personalInvite?.status === "joinable") {
    return (
      <PublicScreen withMap eyebrow="Personal Invite Link" title={<>Join <span className="normal-case">{personalInvite.squadName}</span></>} lead="This link is for one person. It adds you to the Squad and links you to your player.">
        <AcceptInvite token={token} />
      </PublicScreen>
    )
  }
  if (personalInvite && personalInvite.status !== "invalid") {
    return (
      <PublicScreen withMap eyebrow="Personal Invite Link" title="Nothing changed" lead={unchangedReasons[personalInvite.status]}>
        <Link href={`/s/${personalInvite.slug}`} title={`Go to ${personalInvite.squadName}`} className={buttonVariants({ variant: "outline", className: "h-11 w-full text-base" })}>
          <span className="min-w-0 truncate">Go to {personalInvite.squadName}</span>
        </Link>
      </PublicScreen>
    )
  }
  return (
    <PublicScreen withMap isDanger eyebrow="Invite Link" title="This invite is no longer valid" lead="It was used, revoked or never existed. Ask the Squad Owner for a new Invite Link. If you've already joined, open it from your Squads below.">
      <Link href="/" className={buttonVariants({ variant: "outline", className: "h-11 w-full text-base" })}>Go to your Squads</Link>
    </PublicScreen>
  )
}

export default function InvitePage(props: PageProps<"/invite/[token]">) {
  return (
    <Suspense fallback={<PublicScreen withMap eyebrow="Invite Link" title="Joining…" />}>
      <Join params={props.params} />
    </Suspense>
  )
}
