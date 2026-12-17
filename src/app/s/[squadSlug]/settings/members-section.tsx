import { openDatabase } from "@/db/connection"
import { getOrCreateInviteToken, listMembers } from "@/db/invites"
import { readAuthEnv } from "@/lib/auth-env"
import { InviteLinkControls } from "./invite-link-controls"
import { MemberRow } from "./member-row"

const joinedFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" })

/** Settings: the Invite Link and the Members list (Owner only; the page checks). */
export async function MembersSection({ squadSlug, squadId, currentUserId }: { squadSlug: string; squadId: number; currentUserId: string }) {
  const { sqlite, db } = openDatabase()
  const token = getOrCreateInviteToken(db, squadId)
  const members = listMembers(db, squadId)
  sqlite.close()
  const inviteUrl = new URL(`/invite/${token}`, readAuthEnv().PUBLIC_BASE_URL).toString()
  return (
    <section aria-labelledby="members-heading" className="flex flex-col gap-6">
      <h2 id="members-heading" className="font-display text-xl font-semibold">Members &amp; Invite</h2>
      <InviteLinkControls squadSlug={squadSlug} inviteUrl={inviteUrl} />
      <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
        {members.map((member) => (
          <MemberRow
            key={member.userId}
            squadSlug={squadSlug}
            member={{ userId: member.userId, name: member.name, avatar: member.avatar, role: member.role }}
            joinedLabel={joinedFormat.format(member.joinedAt)}
            isYou={member.userId === currentUserId}
          />
        ))}
      </ul>
    </section>
  )
}
