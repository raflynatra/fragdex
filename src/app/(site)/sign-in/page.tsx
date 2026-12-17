import { Suspense } from "react"
import { SignInButtons } from "./sign-in-buttons"

async function SignIn({ searchParams }: { searchParams: PageProps<"/sign-in">["searchParams"] }) {
  const { next, error } = await searchParams
  return <SignInButtons next={typeof next === "string" ? next : "/"} errorCode={typeof error === "string" ? error : null} />
}

export default function SignInPage(props: PageProps<"/sign-in">) {
  return (
    <section className="mx-auto flex min-h-[70vh] w-full max-w-sm flex-col justify-center gap-8 px-6 py-12">
      <div className="flex flex-col gap-2 text-center">
        <p className="font-display text-4xl font-bold tracking-wider text-primary">FRAGDEX</p>
        <h1 className="font-display text-2xl font-semibold">Sign in</h1>
        <p className="text-sm text-muted-foreground">Valorant squad stats, for your squad only.</p>
      </div>
      <Suspense>
        <SignIn searchParams={props.searchParams} />
      </Suspense>
    </section>
  )
}
