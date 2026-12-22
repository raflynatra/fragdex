"use server"

import { cookies } from "next/headers"
import { linkBannerCookieName } from "@/lib/link-banner"
import { requireSquadAccessForAction } from "@/lib/squad-access"

/**
 * Remembers that the caller dismissed this Squad's not-linked banner. Set by the server because Safari keeps a cookie
 * written by page script for 7 days at most. Setting it also re-renders Home and drops the router's cached pages.
 */
export async function dismissLinkBanner(squadSlug: string): Promise<void> {
  const { squadId, user } = await requireSquadAccessForAction(squadSlug)
  const cookieStore = await cookies()
  cookieStore.set(linkBannerCookieName(squadId, user.id), "1", {
    maxAge: 60 * 60 * 24 * 365,
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.PUBLIC_BASE_URL?.startsWith("https://"),
  })
}
