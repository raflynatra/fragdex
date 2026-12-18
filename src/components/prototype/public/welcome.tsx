import { Award, GitCompareArrows, ListOrdered, Swords, Trophy } from "lucide-react"
import { cn } from "cn"
import { ProviderButtons } from "./parts"

/** Illustrative only: invented names and numbers. Never real DB data, because this page is public. */
const sampleRows = [
  { name: "Player One#0001", standing: "#1", acs: "262", winRate: "61%" },
  { name: "Player Two#0002", standing: "#2", acs: "231", winRate: "54%" },
  { name: "Player Three#0003", standing: "#3", acs: "208", winRate: "49%" },
  { name: "Player Four#0004", standing: "#4", acs: "187", winRate: "45%" },
]
const sampleAwards = [{ title: "Sharpshooter", note: "Best HS%", holder: "Player Two#0002" }, { title: "Entry Fragger", note: "Most First Bloods", holder: "Player One#0001" }]

const features = [
  { icon: ListOrdered, name: "Squad Standing", text: "Where each player ranks among your friends for a stat, in a Mode and Act. The Squad stands in for global percentiles." },
  { icon: Award, name: "Awards", text: "A title for whoever leads a stat category. It changes hands as the numbers change." },
  { icon: Trophy, name: "Records", text: "The best single-Match or single-day performance in the Squad, linked to the Match it happened in." },
  { icon: GitCompareArrows, name: "Compare", text: "Put two players side by side, head to head." },
  { icon: Swords, name: "Match detail", text: "Every Match your Squad played, round by round." },
]

const access = [
  { title: "Squads are private", text: "Only Members of a Squad see its stats." },
  { title: "Join with an Invite Link", text: "Ask a friend in a Squad for theirs. Open it, sign in, and you are in." },
  { title: "Creating a Squad is by approval", text: "Only approved Creators can start one. Without a Creator's invite, you can't join or create a Squad yet." },
]

function SampleTable({ className }: { className?: string }) {
  return (
    <figure className={cn("overflow-hidden rounded-xl border border-border bg-card", className)}>
      <figcaption className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5 text-xs">
        <span className="font-medium">Squad Standing · Competitive</span>
        <span className="rounded-full border border-dashed border-border px-2 py-0.5 text-muted-foreground">Sample data</span>
      </figcaption>
      <table className="w-full text-sm">
        <thead className="text-xs text-muted-foreground"><tr><th scope="col" className="px-4 py-2 text-left font-normal">Player</th><th scope="col" className="px-2 py-2 text-right font-normal">Standing</th><th scope="col" className="px-2 py-2 text-right font-normal">ACS</th><th scope="col" className="px-4 py-2 text-right font-normal">Win rate</th></tr></thead>
        <tbody>
          {sampleRows.map((row) => (
            <tr key={row.name} className="border-t border-border">
              <td className="px-4 py-2">{row.name}</td>
              <td className="px-2 py-2 text-right font-mono text-primary">{row.standing}</td>
              <td className="px-2 py-2 text-right font-mono">{row.acs}</td>
              <td className="px-4 py-2 text-right font-mono">{row.winRate}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}

const SignIn = ({ className }: { className?: string }) => <ProviderButtons className={className} />

/** A: one narrow centred column of stacked bordered cards. */
export function WelcomeA() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-10 sm:py-16">
      <section className="flex flex-col gap-5 rounded-xl border border-border bg-card p-5 text-center sm:p-8">
        <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">Welcome to Fragdex</p>
        <h1 className="font-display text-3xl font-semibold leading-tight sm:text-4xl">Valorant stats for you and your friends</h1>
        <p className="text-sm text-muted-foreground">Fragdex tracks the Matches your friend group plays together and shows who is carrying, who clutched, and who holds the records.</p>
        <SignIn />
        <p className="text-xs text-muted-foreground">Sign in with Discord or Google. Squads are private: you need a friend&apos;s Invite Link to join one.</p>
      </section>
      <SampleTable />
      <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
        <h2 className="mb-3 text-center font-display text-xl font-semibold">What you get</h2>
        <ul className="flex flex-col gap-3 text-sm">
          {features.map((feature) => <li key={feature.name}><span className="font-medium">{feature.name}.</span> <span className="text-muted-foreground">{feature.text}</span></li>)}
        </ul>
      </section>
      <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
        <h2 className="mb-3 text-center font-display text-xl font-semibold">How you get in</h2>
        <ol className="flex flex-col gap-3 text-sm">
          {access.map((step) => <li key={step.title}><span className="font-medium">{step.title}.</span> <span className="text-muted-foreground">{step.text}</span></li>)}
        </ol>
      </section>
    </main>
  )
}

/** B: split panel. A full-height product shot on the left, the pitch and sign-in on the right (stacked on mobile). */
export function WelcomeB() {
  return (
    <main className="grid flex-1 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
      <aside className="flex flex-col justify-center gap-4 border-b border-border bg-card px-4 py-8 sm:px-8 lg:border-b-0 lg:border-r lg:px-14 lg:py-16">
        <p className="text-xs font-medium uppercase tracking-widest text-primary">A look inside</p>
        <SampleTable className="bg-background" />
        <ul className="grid gap-3 sm:grid-cols-2" aria-label="Sample Awards">
          {sampleAwards.map((award) => (
            <li key={award.title} className="rounded-lg border border-border bg-background px-3 py-2.5">
              <p className="flex items-center gap-1.5 text-sm font-semibold"><Award className="size-4 text-primary" aria-hidden />{award.title}</p>
              <p className="text-xs text-muted-foreground">{award.note} · {award.holder}</p>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">Sample data, not real players.</p>
      </aside>
      <section className="flex flex-col justify-center px-4 py-8 sm:px-8 lg:px-14 lg:py-16">
        <div className="flex w-full max-w-md flex-col gap-6">
          <header className="flex flex-col gap-2">
            <h1 className="font-display text-4xl font-semibold leading-tight lg:text-5xl">Your Squad&apos;s Valorant stats, <span className="text-primary">for your Squad only.</span></h1>
            <p className="text-sm text-muted-foreground">Fragdex is a stats tracker for a Valorant friend group: Squad Standing, Awards, Records, Compare and Match detail.</p>
          </header>
          <SignIn />
          <dl className="flex flex-col divide-y divide-border rounded-lg border border-border text-sm">
            {access.map((step) => (
              <div key={step.title} className="flex flex-col gap-0.5 px-3 py-2.5">
                <dt className="font-medium">{step.title}</dt>
                <dd className="text-muted-foreground">{step.text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </main>
  )
}

/** C: editorial. Oversized headline, numbered ruled feature list, sample Awards as a mono list, sign-in at the end. No cards. */
export function WelcomeC() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-12 px-4 py-10 sm:px-6 sm:py-20">
      <header className="flex flex-col gap-4">
        <p className="flex items-center gap-3 text-xs font-medium uppercase tracking-widest text-muted-foreground"><span className="h-0.5 w-8 bg-primary" aria-hidden />Valorant squad stats</p>
        <h1 className="font-display text-5xl font-bold uppercase leading-none tracking-wide sm:text-7xl">Who&apos;s carrying your Squad?</h1>
        <p className="max-w-xl text-base text-muted-foreground">Fragdex tracks the Matches your friend group plays together. Private to your Squad, no global ladder.</p>
        <SignIn className="max-w-sm" />
      </header>
      <section aria-labelledby="inside">
        <h2 id="inside" className="mb-3 font-display text-2xl font-semibold uppercase tracking-wide">Inside</h2>
        <ol className="border-t border-border">
          {features.map((feature, featureIndex) => (
            <li key={feature.name} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-3 border-b border-border py-4 sm:grid-cols-[3rem_14rem_minmax(0,1fr)]">
              <span className="font-mono text-sm text-primary">{String(featureIndex + 1).padStart(2, "0")}</span>
              <span className="font-display text-xl font-semibold">{feature.name}</span>
              <span className="col-start-2 text-sm text-muted-foreground sm:col-start-3">{feature.text}</span>
            </li>
          ))}
        </ol>
      </section>
      <section aria-labelledby="sample">
        <h2 id="sample" className="mb-3 flex flex-wrap items-baseline gap-3 font-display text-2xl font-semibold uppercase tracking-wide">Standing<span className="font-sans text-xs font-normal normal-case tracking-normal text-muted-foreground">Sample data, not real players</span></h2>
        <ol className="border-t border-border font-mono text-sm">
          {sampleRows.map((row) => (
            <li key={row.name} className="flex items-baseline gap-4 border-b border-border py-2">
              <span className="w-8 text-primary">{row.standing}</span>
              <span className="min-w-0 flex-1 truncate">{row.name}</span>
              <span className="text-muted-foreground">ACS {row.acs}</span>
            </li>
          ))}
        </ol>
      </section>
      <section aria-labelledby="access">
        <h2 id="access" className="mb-3 font-display text-2xl font-semibold uppercase tracking-wide">How you get in</h2>
        <ul className="grid gap-6 border-t border-border pt-4 sm:grid-cols-3">
          {access.map((step) => (
            <li key={step.title}>
              <p className="font-medium">{step.title}</p>
              <p className="text-sm text-muted-foreground">{step.text}</p>
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}
