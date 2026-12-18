import { assertDevOnly } from "@/components/prototype/dev-only"

/** Dev-only prototype area (404 outside `next dev`). `pt-7` leaves room for the fixed variant bar; sticky headers use `top-7`. */
export default function PrototypeLayout({ children }: LayoutProps<"/prototype">) {
  assertDevOnly()
  return <div className="flex flex-1 flex-col pt-7">{children}</div>
}
