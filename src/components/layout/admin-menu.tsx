"use client"

import Link from "next/link"
import { Suspense, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { createAuthClient } from "better-auth/react"
import { AgentIcon } from "@/components/atoms/agent-icon"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { carryParams, profileHref } from "@/lib/act-filter"

export type AdminMenuData = { riotId: string; agent: { iconUrl: string | null; name: string } | null }
export type SignedInUser = { name: string; email: string; avatar: string | null }

const authClient = createAuthClient()

const itemClassName = "rounded-md px-2 py-1.5 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
const triggerClassName =
  "cursor-pointer rounded-full outline-none ring-2 ring-transparent transition hover:scale-105 hover:ring-primary data-popup-open:ring-primary focus-visible:ring-ring"

function AdminMenuPopover({ admin, user, carriedParams }: { admin: AdminMenuData | null; user: SignedInUser; carriedParams?: URLSearchParams }) {
  const router = useRouter()
  const [isOpen, setIsOpen] = useState(false)
  const [name, tag] = admin ? admin.riotId.split("#") : ["", undefined]
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger aria-label="Admin menu" className={triggerClassName} openOnHover delay={100} closeDelay={200}>
        {admin ? <AgentIcon iconUrl={admin.agent?.iconUrl ?? null} name={admin.agent?.name ?? name} showTitle={false} /> : <Avatar><AvatarFallback>A</AvatarFallback></Avatar>}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-60 gap-1">
        {admin ? (
          <div className="flex items-center gap-2 px-2 py-1.5">
            <span className="min-w-0 flex-1 truncate font-display font-semibold">
              {name}
              {tag !== undefined && <span className="text-muted-foreground">#{tag}</span>}
            </span>
            <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs text-primary">Admin</span>
          </div>
        ) : (
          <p className="px-2 py-1.5 text-muted-foreground">No admin yet</p>
        )}
        <nav aria-label="Admin" className="flex flex-col border-t border-border pt-1">
          {admin && (
            <Link
              href={carriedParams ? carryParams(profileHref(admin.riotId), carriedParams) : profileHref(admin.riotId)}
              className={itemClassName}
              onClick={() => setIsOpen(false)}
            >
              View profile
            </Link>
          )}
          <Link href="/players" className={itemClassName} onClick={() => setIsOpen(false)}>
            Manage players
          </Link>
        </nav>
        <div className="flex flex-col border-t border-border pt-1">
          <p className="truncate px-2 py-1 text-xs text-muted-foreground" title={user.email}>Signed in as {user.name}</p>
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

function AdminMenuWithParams({ admin, user }: { admin: AdminMenuData | null; user: SignedInUser }) {
  return <AdminMenuPopover admin={admin} user={user} carriedParams={useSearchParams()} />
}

/** Header avatar menu for the admin Tracked Player; the profile link carries mode/act once the search params resolve. */
export function AdminMenu({ admin, user }: { admin: AdminMenuData | null; user: SignedInUser }) {
  return (
    <Suspense fallback={<AdminMenuPopover admin={admin} user={user} />}>
      <AdminMenuWithParams admin={admin} user={user} />
    </Suspense>
  )
}
