"use server"

import { revalidatePath } from "next/cache"
import { redirect, RedirectType } from "next/navigation"
import { openDatabase } from "@/db/connection"
import { acceptPlayerInvite } from "@/db/invites"
import { requireUserForAction } from "@/lib/session"

/**
 * Uses a personal Invite Link for the signed-in User and lands them on the Squad Home; otherwise the invite page re-renders with why.
 * The token arrives in FormData, not as a string argument: `next dev` prints Server Function arguments.
 */
export async function acceptPersonalInvite(formData: FormData): Promise<void> {
  const user = await requireUserForAction()
  const token = formData instanceof FormData ? formData.get("token") : null
  const { sqlite, db } = openDatabase()
  const result = (() => {
    try {
      return typeof token === "string" ? acceptPlayerInvite(db, user.id, token) : null
    } finally {
      sqlite.close()
    }
  })()
  revalidatePath("/", "layout")
  if (result?.status === "joinable") redirect(`/s/${result.slug}`, RedirectType.replace)
}
