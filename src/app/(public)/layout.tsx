import { SiteHeader } from "@/components/layout/site-header"

/** Sign-in and invite: the site header, then a full-bleed `PublicScreen` (it renders its own `main`). */
export default function PublicLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SiteHeader />
      {children}
    </>
  )
}
