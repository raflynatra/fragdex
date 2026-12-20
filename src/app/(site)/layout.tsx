import { SiteHeader } from "@/components/layout/site-header"

/** Pages outside a Squad (Account, Admin): brand and account menu only. */
export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl flex-1">{children}</main>
    </>
  )
}
