"use client"

import { createAuthClient } from "better-auth/react"
import { Button } from "@/components/ui/button"
import { safeNextPath } from "@/lib/next-path"

const authClient = createAuthClient()

export function SignInButtons({ next }: { next: string }) {
  const callbackURL = safeNextPath(next)
  return (
    <div className="flex flex-col gap-2">
      <Button onClick={() => authClient.signIn.social({ provider: "discord", callbackURL })}>Continue with Discord</Button>
      <Button variant="outline" onClick={() => authClient.signIn.social({ provider: "google", callbackURL })}>Continue with Google</Button>
    </div>
  )
}
