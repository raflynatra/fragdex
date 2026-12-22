# Fragdex — Valorant squad stats

A hosted stats tracker for groups of friends: each Squad collects its players' Valorant matches over time and shows per-player stats, rank history, and how they do together. Squads are private to their Members.

## Players

**Tracked Player**:
A player on at least one Squad's list, whose matches the tracker collects and keeps. Player and Match data is stored once for the whole instance; a Squad only sees its own Tracked Players. Only Tracked Players have saved history.
_Avoid_: User, account, member

**Riot ID**:
A player's display name in `name#tag` form. Can change; used for lookup, never as identity.
_Avoid_: Username, gamertag

**PUUID**:
Riot's permanent identifier for a player; the identity of a Tracked Player.
_Avoid_: Player ID, account ID

**Removal**:
Taking a player off a Squad's list. They are hidden from that Squad at once. If no other Squad tracks them they stop syncing and their data is purged after a 24-hour grace period; re-adding them within it restores everything except their unused personal Invite Link, which the Removal deletes. Matches other Tracked Players were in are kept.
_Avoid_: Untrack, delete

## Accounts

**User**:
A person signed in with Discord or Google. Not a Tracked Player, though a User may link to one (see Linked Player).
_Avoid_: Account (in prose), player, member (a Member is a User within one Squad)

**Owner**:
The User who manages one Squad: its Tracked Players, API Key, Invite Links and Members. One per Squad; ownership can be transferred.
_Avoid_: Admin (old single-squad term), moderator

**Member**:
A User who belongs to a Squad and can view its pages and press "Sync now". The Owner is also a Member.
_Avoid_: Viewer, follower

**Operator**:
The person running the instance. While sign-up is invite-only, decides on the admin page which Users are Creators.
_Avoid_: Admin, superuser

**Creator**:
A User the Operator has allowed to create Squads. Everyone else can only join by Invite Link.
_Avoid_: Approved user, premium

**Invite Link**:
A link that lets a signed-in User into a Squad. There are two kinds. The **group link** is the Squad's one revocable link: anyone who opens it becomes a Member, without a Linked Player. A **personal link** is for one person: the Owner makes it for a Tracked Player nobody is linked to, and the first person it applies to becomes a Member (if not already) and is linked to that player, which uses the link up.
_Avoid_: Invite code, join link

**API Key**:
A Squad's own HenrikDev key, saved by the Owner, stored encrypted and never shown again. Pays for Syncs of that Squad's Tracked Players; a player tracked by several Squads is synced once with any of their valid keys.
_Avoid_: Token, secret (in prose)

**Linked Player**:
The Tracked Player that the Squad's Owner has marked a User as being. Each player is linked to at most one User per Squad, and the app does not verify who someone is. Home features the viewer's Linked Player first. Members see theirs on Account but can't change it.
_Avoid_: Main account, claimed player

## Matches

**Match**:
One completed Valorant game, with its players, teams, and rounds.
_Avoid_: Game, session

**Mode**:
The queue a Match was played in (Competitive, Unrated, Deathmatch, …). Stats are always computed within a single Mode, never across Modes.
_Avoid_: Queue type, game type

**Round**:
One round within a Match, won by one team, with its plant/defuse and economy.
_Avoid_: Turn

**Act**:
Riot's competitive season unit (grouped into Episodes); ranks reset each Act. Stats are filtered by Act, with All-time as an option.
_Avoid_: Season, split

**First Blood**:
The first kill of a Round. Its mirror is a **First Death**.
_Avoid_: Opening kill, entry

**KAST**:
Share of Rounds in which a player got a Kill, an Assist, Survived, or was Traded (a teammate killed their killer within 3 s).
_Avoid_: Round contribution

**Performance Score**:
Riot's own 0–500 per-Match rating shown on the in-game scoreboard since patch 13.06 (replaced ACS there). Taken from the API, not computed. Missing for older Matches.
_Avoid_: Rating, PS (in prose)

**Clutch**:
A Round won by a player who was the last one alive on their Team against one or more opponents (1vX).
_Avoid_: Ace (an Ace is a 5-kill Round), retake

**Squad Standing**:
A Tracked Player's position among ranked Tracked Players for one stat, in one Mode and Act (e.g. "#2 in squad for ADR"). The squad stands in for global percentiles.
_Avoid_: Percentile, rank (Rank is the competitive tier)

**Award**:
A title held by the ranked Tracked Player who leads one stat category for a Mode and Act (e.g. "Sharpshooter" for best HS%). Changes hands as stats change.
_Avoid_: Badge, achievement, trophy

**Record**:
The best single-Match or single-day performance in the squad for one stat (e.g. most kills in a Match), with the Match it happened in.
_Avoid_: High score, personal best (a personal best belongs to one player)

**Remake**:
A Match abandoned by vote in its first Rounds and voided, with no RR change. Detected as: ended by surrender, ≤ 3 real Rounds, no RR change. Different from a surrender later in the Match, which counts.
_Avoid_: Forfeit, cancelled match

**Excluded Match**:
A saved Match that counts toward no stats: a Remake or a custom game.
_Avoid_: Ignored match, invalid match

**Sync**:
Pulling a Tracked Player's newest Matches into the tracker.
_Avoid_: Refresh, update, poll

**Backfill**:
The one-time deep fetch of a newly added Tracked Player's older Matches, as far back as the data source allows.
_Avoid_: Import, initial sync

## Together

**Squad**:
A named group with its own Tracked Players, Members, Owner and API Key; all its pages live under `/s/[squadSlug]`. A User can be in several Squads.
_Avoid_: Team (a Team is one side within a Match), group, friends list, workspace

**Team**:
One of the two sides in a Match.
_Avoid_: Side, squad

**Party**:
The group of players who queued into a Match together. Teammates outside your Party were matched with you at random.
_Avoid_: Group, premade, lobby

**Played Together**:
Two Tracked Players were in the same Party in a Match. Being placed on the same Team at random does not count.
_Avoid_: Shared match, duo game

**Stack**:
The exact set of two or more Tracked Players in the same Party in a Match. A trio's Match counts for that trio's Stack only, not for the pairs within it; pairs are covered by Played Together.
_Avoid_: Party, group, premade

**Head-to-Head**:
Two Tracked Players were on opposing teams in the same Match.
_Avoid_: Versus match, played against
