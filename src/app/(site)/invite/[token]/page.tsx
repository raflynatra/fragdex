import { Suspense } from "react"
import { redirect } from "next/navigation"
import { openDatabase } from "@/db/connection"
import { joinByInvite } from "@/db/invites"
import { LoadingBox } from "@/components/layout/state-box"
import { requireUser } from "@/lib/session"
import { SectionHeading } from "@/components/atoms/section-heading"

/** Joins the signed-in User (a signed-out visitor is sent to sign-in and back here by `requireUser`) and lands them on the Squad Home. The token is never logged. */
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
    <div className="flex flex-col gap-2 text-center">
      <SectionHeading as="h1">This invite is no longer valid</SectionHeading>
      <p className="text-sm text-muted-foreground">Ask the Squad Owner for a new invite link.</p>
    </div>
  )
}

export default function InvitePage(props: PageProps<"/invite/[token]">) {
  return (
    <section className="mx-auto flex min-h-[50vh] w-full max-w-md flex-col justify-center px-6 py-12">
      <Suspense fallback={<LoadingBox />}>
        <Join params={props.params} />
      </Suspense>
    </section>
  )
}
