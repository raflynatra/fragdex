import { Suspense } from "react"
import { LoadingBox } from "@/components/layout/state-box"
import { requireSquadAccess } from "@/lib/squad-access"
import { MembersSection } from "./members-section"

async function Settings({ params }: { params: PageProps<"/s/[squadSlug]/settings">["params"] }) {
  const { squadSlug } = await params
  const { squadId, user } = await requireSquadAccess(squadSlug, { role: "owner" })
  return (
    <div className="flex flex-col gap-10">
      <MembersSection squadSlug={squadSlug} squadId={squadId} currentUserId={user.id} />
    </div>
  )
}

export default function SettingsPage(props: PageProps<"/s/[squadSlug]/settings">) {
  return (
    <section className="flex flex-col gap-6 px-6 py-8">
      <h1 className="font-display text-2xl font-semibold">Settings</h1>
      <Suspense fallback={<LoadingBox />}>
        <Settings params={props.params} />
      </Suspense>
    </section>
  )
}
