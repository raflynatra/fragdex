import { Suspense } from "react"
import { EmptyBox, LoadingBox } from "@/components/layout/state-box"
import { openDatabase } from "@/db/connection"
import { listAccountSquads, listSignInProviders } from "@/db/account"
import { requireUser } from "@/lib/session"
import { SectionHeading } from "@/components/atoms/section-heading"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { DeleteAccountControl } from "./delete-account-control"
import { SquadsMasterDetail } from "./squads-master-detail"

const PROVIDER_LABELS: Record<string, string> = { discord: "Discord", google: "Google" }
const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]!.toUpperCase()).join("")

async function AccountContent() {
  const user = await requireUser()
  const { sqlite, db } = openDatabase()
  const accountSquads = listAccountSquads(db, user.id)
  const providers = listSignInProviders(db, user.id)
  sqlite.close()
  const ownedSquadNames = accountSquads.filter((accountSquad) => accountSquad.role === "owner").map((accountSquad) => accountSquad.name)
  return (
    <div className="space-y-8">
      <section aria-label="Sign-in identity" className="rounded-lg border border-border bg-card p-4">
        <div className="flex items-center gap-3">
          <Avatar size="lg">
            {user.image && <AvatarImage src={user.image} alt="" referrerPolicy="no-referrer" />}
            <AvatarFallback>{initialsOf(user.name)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="truncate font-display text-lg font-semibold">{user.name}</p>
            <p className="truncate text-sm text-muted-foreground" title={user.email}>{user.email}</p>
          </div>
        </div>
        {providers.length > 0 && (
          <dl className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border pt-3 text-sm">
            <dt className="text-muted-foreground">Signed in with</dt>
            <dd className="flex flex-wrap gap-1.5">
              {providers.map((provider) => <span key={provider} className="rounded-full bg-muted px-2 py-0.5 text-xs">{PROVIDER_LABELS[provider] ?? provider}</span>)}
            </dd>
          </dl>
        )}
      </section>
      <section aria-labelledby="account-squads-heading">
        <SectionHeading as="h2" id="account-squads-heading" className="mb-3">Your Squads <span className="font-sans text-sm font-normal normal-case tracking-normal text-muted-foreground">({accountSquads.length})</span></SectionHeading>
        {accountSquads.length === 0 ? (
          <EmptyBox message="You are not in a Squad yet" hint="Ask a friend for an Invite Link to join theirs." />
        ) : (
          <SquadsMasterDetail squads={accountSquads} />
        )}
      </section>
      <section aria-labelledby="account-danger-heading">
        <SectionHeading as="h2" id="account-danger-heading" className="text-destructive">Danger zone</SectionHeading>
        <DeleteAccountControl ownedSquadNames={ownedSquadNames} />
      </section>
    </div>
  )
}

export default function AccountPage() {
  return (
    <div className="px-4 py-6 sm:px-6">
      <SectionHeading as="h1" className="mb-4">Account</SectionHeading>
      <Suspense fallback={<LoadingBox className="h-24" />}>
        <AccountContent />
      </Suspense>
    </div>
  )
}
