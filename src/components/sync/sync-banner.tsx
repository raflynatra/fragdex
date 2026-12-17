import Link from "next/link"

/** Failure banner: shown only for a failed job or an invalid config; the parent decides when to render it. */
export function SyncBanner({ messages }: { messages: string[] }) {
  return (
    <div role="alert" className="border-b border-destructive/40 bg-destructive/10 text-sm text-destructive">
      <ul className="mx-auto max-w-7xl px-6 py-2">
        {messages.map((message) => (
          <li key={message}>{message}</li>
        ))}
      </ul>
    </div>
  )
}

/** Same styling as the failure banner. The Owner's copy links to Settings; a Member's carries no key detail. */
export function ApiKeyBanner({ message, settingsHref }: { message: string; settingsHref?: string }) {
  return (
    <div role="alert" className="border-b border-destructive/40 bg-destructive/10 text-sm text-destructive">
      <p className="mx-auto max-w-7xl px-6 py-2">
        {message}
        {settingsHref && <> <Link href={settingsHref} className="underline underline-offset-2">Open Settings</Link></>}
      </p>
    </div>
  )
}
