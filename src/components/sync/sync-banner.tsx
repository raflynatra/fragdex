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
