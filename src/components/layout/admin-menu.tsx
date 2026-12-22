"use client"

import Link from "next/link"
import { Suspense, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { createAuthClient } from "better-auth/react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { carryParams, profileHref } from "@/lib/act-filter"

export type AdminMenuData = { riotId: string }
export type SquadAccess = { isCreator: boolean; squads: { slug: string; name: string; role: "owner" | "member" }[] }
export type SignedInUser = { name: string; email: string; avatar: string | null }

const authClient = createAuthClient()

const itemClassName = "flex min-h-11 items-center rounded-md px-2 py-1.5 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring md:min-h-0"
const triggerClassName =
  "flex size-11 cursor-pointer items-center justify-center rounded-full outline-none ring-2 ring-transparent transition hover:scale-105 hover:ring-primary data-popup-open:ring-primary focus-visible:ring-ring sm:size-9"

function initialsOf(name: string) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((word) => word.charAt(0).toUpperCase()).join("")
  return initials || "?"
}

function AccountMenuPopover({ admin, squadSlug, isOwner, user, isOperator, squadAccess, carriedParams }: { admin: AdminMenuData | null; squadSlug: string | null; isOwner: boolean; user: SignedInUser; isOperator: boolean; squadAccess: SquadAccess; carriedParams?: URLSearchParams }) {
  const router = useRouter()
  const [isOpen, setIsOpen] = useState(false)
  const [name, tag] = admin ? admin.riotId.split("#") : ["", undefined]
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger aria-label="Account menu" className={triggerClassName} openOnHover delay={100} closeDelay={200}>
        <Avatar>
          {user.avatar && <AvatarImage src={user.avatar} alt="" referrerPolicy="no-referrer" />}
          <AvatarFallback>{initialsOf(user.name)}</AvatarFallback>
        </Avatar>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 gap-1">
        <div className="flex flex-col px-2 py-1.5">
          <span className="truncate font-display font-semibold">{user.name}</span>
          <span className="truncate text-xs text-muted-foreground" title={user.email}>{user.email}</span>
        </div>
        {squadSlug === null ? null : admin ? (
          <div className="flex items-center gap-2 border-t border-border px-2 py-1.5">
            <span className="min-w-0 flex-1 truncate font-display font-semibold">
              {name}
              {tag !== undefined && <span className="text-muted-foreground">#{tag}</span>}
            </span>
            <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs text-primary">You</span>
          </div>
        ) : isOwner ? (
          <div className="flex flex-col border-t border-border pt-1">
            <Link
              href={carriedParams ? carryParams(`/s/${squadSlug}/settings?tab=members`, carriedParams) : `/s/${squadSlug}/settings?tab=members`}
              className={`${itemClassName} text-muted-foreground underline underline-offset-4`}
              onClick={() => setIsOpen(false)}
            >
              No Linked Player yet
            </Link>
          </div>
        ) : (
          <p className="border-t border-border px-2 py-1.5 text-muted-foreground">No Linked Player yet. Ask the Owner to link you.</p>
        )}
        {squadSlug !== null && (admin || isOwner) && <nav aria-label="Admin" className="flex flex-col border-t border-border pt-1">
          {admin && (
            <Link
              href={carriedParams ? carryParams(profileHref(squadSlug, admin.riotId), carriedParams) : profileHref(squadSlug, admin.riotId)}
              className={itemClassName}
              onClick={() => setIsOpen(false)}
            >
              View profile
            </Link>
          )}
          {isOwner && (
            <Link href={`/s/${squadSlug}/settings`} className={itemClassName} onClick={() => setIsOpen(false)}>
              Settings
            </Link>
          )}
        </nav>}
        <div className="flex flex-col border-t border-border pt-1">
          <Link href="/account" className={itemClassName} onClick={() => setIsOpen(false)}>
            Account
          </Link>
          {squadAccess.squads.length > 1 && (
            <nav aria-label="Switch Squad" className="flex flex-col">
              <span className="px-2 pt-1 text-xs text-muted-foreground">Squads</span>
              {squadAccess.squads.map((userSquad) => (
                <Link key={userSquad.slug} href={`/s/${userSquad.slug}`} aria-current={userSquad.slug === squadSlug ? "page" : undefined}
                  className={`${itemClassName} aria-[current=page]:font-semibold aria-[current=page]:text-primary`} onClick={() => setIsOpen(false)}>
                  <span className="truncate">{userSquad.name}</span>
                </Link>
              ))}
            </nav>
          )}
          {squadAccess.isCreator && (
            <Link href="/?create=1" className={itemClassName} onClick={() => setIsOpen(false)}>
              Create a Squad
            </Link>
          )}
          {isOperator && (
            <Link href="/admin" className={itemClassName} onClick={() => setIsOpen(false)}>
              Admin
            </Link>
          )}
          <button
            type="button"
            className={`${itemClassName} cursor-pointer text-left`}
            onClick={async () => {
              await authClient.signOut()
              router.replace("/sign-in")
              router.refresh()
            }}
          >
            Sign out
          </button>
        </div>
      </PopoverContent>
    </Popover>
  )
}

function AccountMenuWithParams({ admin, squadSlug, isOwner, user, isOperator, squadAccess }: { admin: AdminMenuData | null; squadSlug: string | null; isOwner: boolean; user: SignedInUser; isOperator: boolean; squadAccess: SquadAccess }) {
  return <AccountMenuPopover admin={admin} squadSlug={squadSlug} isOwner={isOwner} user={user} isOperator={isOperator} squadAccess={squadAccess} carriedParams={useSearchParams()} />
}

/** Header avatar menu for the signed-in User; outside a Squad (`squadSlug` null) it shows the account and Sign out only. The profile link carries mode/act once the search params resolve. */
export function AdminMenu({ admin, squadSlug, isOwner = false, user, isOperator = false, squadAccess }: { admin: AdminMenuData | null; squadSlug: string | null; isOwner?: boolean; user: SignedInUser; isOperator?: boolean; squadAccess: SquadAccess }) {
  return (
    <Suspense fallback={<AccountMenuPopover admin={admin} squadSlug={squadSlug} isOwner={isOwner} user={user} isOperator={isOperator} squadAccess={squadAccess} />}>
      <AccountMenuWithParams admin={admin} squadSlug={squadSlug} isOwner={isOwner} user={user} isOperator={isOperator} squadAccess={squadAccess} />
    </Suspense>
  )
}
