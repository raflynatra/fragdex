import { Suspense } from "react"
import Link from "next/link"
import { redirect } from "next/navigation"
import { openDatabase } from "@/db/connection"
import { joinByInvite } from "@/db/invites"
import { buttonVariants } from "@/components/ui/button"
import { PublicScreen } from "@/components/public/public-screen"
import { requireUser } from "@/lib/session"

/** Joins the signed-in User (a signed-out visitor is sent to sign-in and back here by `requireUser`) and lands them on the Squad Home. The token is never logged. There is no Join button. */
async function Join({ params }: { params: PageProps<"/invite/[token]">["params"] }) {
  const { token } = await params
  const user = await requireUser()
  const { sqlite, db } = openDatabase()
  const result = (() => {
    try {
      return joinByInvite(db, user.id, token)
    } finally {
      sqlite.close()
    }
  })()
  if (result.status !== "invalid") redirect(`/s/${result.slug}`)
  return (
    <PublicScreen withMap isDanger eyebrow="Invite Link" title="This invite is no longer valid" lead="It was revoked or never existed. Ask the Squad Owner for a new Invite Link.">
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
