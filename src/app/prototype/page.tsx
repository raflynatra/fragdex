import Link from "next/link"
import { assertDevOnly } from "@/components/prototype/dev-only"
import { prototypes } from "@/components/prototype/registry"

export default function PrototypeIndex() {
  assertDevOnly()
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-10">
      <h1 className="font-display text-3xl font-bold">Prototypes</h1>
      <p className="mt-2 text-sm text-muted-foreground">Dev-only. Real local DB data. Flip variants with the yellow bar or the arrow keys; the pick is in the URL (<code>?v=b</code>).</p>
      <ul className="mt-6 divide-y divide-border rounded-lg border border-border bg-card">
        {prototypes.map((prototype) => (
          <li key={prototype.href}>
            <Link href={prototype.href} className="flex flex-col gap-1 px-4 py-3 hover:bg-muted">
              <span className="font-medium">{prototype.title} <span className="text-xs text-muted-foreground">#{prototype.issue}</span></span>
              <span className="text-sm text-muted-foreground">{prototype.variants}</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  )
}
