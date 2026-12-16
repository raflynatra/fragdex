import { Suspense } from "react"
import { SignInButtons } from "./sign-in-buttons"

// Functional placeholder: the visual design comes from the frontend pass.
async function SignIn({ searchParams }: { searchParams: PageProps<"/sign-in">["searchParams"] }) {
  const { next } = await searchParams
  return <SignInButtons next={typeof next === "string" ? next : "/"} />
}

export default function SignInPage(props: PageProps<"/sign-in">) {
  return (
    <section className="mx-auto flex max-w-sm flex-col gap-4 px-6 py-16">
      <h1 className="font-display text-2xl font-bold">Sign in to Fragdex</h1>
      <Suspense>
        <SignIn searchParams={props.searchParams} />
      </Suspense>
    </section>
  )
}
