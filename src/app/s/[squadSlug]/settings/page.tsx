import { Suspense } from "react"
import { LoadingBox } from "@/components/layout/state-box"
import { requireSquadAccess } from "@/lib/squad-access"
import { ApiKeySection } from "./api-key-section"
import { DangerZoneSection } from "./danger-zone-section"
import { MembersSection } from "./members-section"
import { PlayersSection } from "./players-section"
import { SquadProfileSection } from "./squad-profile-section"
import { SectionHeading } from "@/components/atoms/section-heading"
import { parseSettingsTab, SettingsTabs } from "./settings-tabs"

/** Owner-only Squad Settings: four tabs (`?tab=`), one section component per concern, each given the Squad. */
async function SettingsSections({ params, searchParams }: PageProps<"/s/[squadSlug]/settings">) {
  const { squadSlug } = await params
  const { act: rawAct, mode: rawMode, tab: rawTab } = await searchParams
  const { squadId, user } = await requireSquadAccess(squadSlug, { role: "owner" }) // not-found for a Member and a non-member
  const carriedParams = new URLSearchParams()
  if (typeof rawMode === "string") carriedParams.set("mode", rawMode)
  if (typeof rawAct === "string") carriedParams.set("act", rawAct)
  const squad = { squadId, squadSlug, carriedQuery: carriedParams.toString() }
  const activeTab = parseSettingsTab(rawTab)
  return (
    <div className="flex flex-col gap-8">
      <SettingsTabs baseHref={`/s/${squadSlug}/settings`} carriedQuery={squad.carriedQuery} activeTab={activeTab} />
      {activeTab === "players" && <PlayersSection {...squad} />}
      {activeTab === "members" && <MembersSection squadSlug={squadSlug} squadId={squadId} currentUserId={user.id} />}
      {activeTab === "api-key" && <ApiKeySection squadId={squadId} squadSlug={squadSlug} />}
      {activeTab === "squad" && (
        <>
          <SquadProfileSection squadId={squadId} squadSlug={squadSlug} />
          <DangerZoneSection squadId={squadId} squadSlug={squadSlug} />
        </>
      )}
    </div>
  )
}

export default function SettingsPage(props: PageProps<"/s/[squadSlug]/settings">) {
  return (
    <div className="space-y-8 p-6">
      <SectionHeading as="h1">Settings</SectionHeading>
      <Suspense fallback={<LoadingBox className="h-64" />}>
        <SettingsSections {...props} />
      </Suspense>
    </div>
  )
}
