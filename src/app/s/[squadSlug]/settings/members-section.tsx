import { listActivePlayers } from "@/db/account"
import { openDatabase } from "@/db/connection"
import { getOrCreateInviteToken, listInvitablePlayers, listMembers } from "@/db/invites"
import { readAuthEnv } from "@/lib/auth-env"
import { InviteLinkControls } from "./invite-link-controls"
import { MemberRow } from "./member-row"
import { PlayerInviteControls } from "./player-invite-controls"
import { SectionHeading } from "@/components/atoms/section-heading"

const joinedFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" })

/** Settings: the group and personal Invite Links and the Members list (Owner only; the page checks). */
export async function MembersSection({ squadSlug, squadId, currentUserId }: { squadSlug: string; squadId: number; currentUserId: string }) {
  const { sqlite, db } = openDatabase()
  const token = getOrCreateInviteToken(db, squadId)
  const members = listMembers(db, squadId)
  const trackedPlayers = listActivePlayers(db, squadId)
  const invitablePlayers = listInvitablePlayers(db, squadId)
  sqlite.close()
  const { PUBLIC_BASE_URL } = readAuthEnv()
  const inviteUrlFor = (inviteToken: string) => new URL(`/invite/${inviteToken}`, PUBLIC_BASE_URL).toString()
  return (
    <section aria-labelledby="members-heading" className="flex flex-col gap-8">
      <SectionHeading as="h2" id="members-heading">Members &amp; Invite</SectionHeading>
      <InviteLinkControls squadSlug={squadSlug} inviteUrl={inviteUrlFor(token)} />
      <PlayerInviteControls
        squadSlug={squadSlug}
        hasTrackedPlayers={trackedPlayers.length > 0}
        players={invitablePlayers.map(({ puuid, riotId, token: playerToken }) => ({ puuid, riotId, inviteUrl: playerToken ? inviteUrlFor(playerToken) : null }))}
      />
      <div className="flex flex-col gap-3">
        <SectionHeading as="h3">Members</SectionHeading>
        <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
          {members.map((member) => {
            const takenPuuids = new Set(members.filter((otherMember) => otherMember.userId !== member.userId).map((otherMember) => otherMember.linkedPuuid))
            return (
              <MemberRow
                key={member.userId}
                squadSlug={squadSlug}
                member={{ userId: member.userId, name: member.name, avatar: member.avatar, role: member.role }}
                joinedLabel={joinedFormat.format(member.joinedAt)}
                isYou={member.userId === currentUserId}
                linkedPuuid={trackedPlayers.some((trackedPlayer) => trackedPlayer.puuid === member.linkedPuuid) ? member.linkedPuuid : null}
                playerOptions={trackedPlayers.filter((trackedPlayer) => !takenPuuids.has(trackedPlayer.puuid))}
              />
            )
          })}
        </ul>
      </div>
    </section>
  )
}
