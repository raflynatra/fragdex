import { SiteHeader } from "@/components/layout/site-header"

/** App chrome for every Squad page; the header checks Squad access, and so does each page. */
export default function SquadLayout({ children, params }: LayoutProps<"/s/[squadSlug]">) {
  return (
    <>
      <SiteHeader squadParams={params} />
      <main className="mx-auto w-full max-w-7xl flex-1">{children}</main>
    </>
  )
}
