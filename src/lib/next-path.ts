/** The `next` query value if it is a same-site path ("/…", not "//host" or "/\host"), else "/". Stops open redirects after sign-in. */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\") || /[\x00-\x1f\x7f]/.test(next)) return "/"
  return next
}

/** `/sign-in?next=<path>`, omitting `next` for the home page. */
export function signInHref(next: string): string {
  const target = safeNextPath(next)
  return target === "/" ? "/sign-in" : `/sign-in?next=${encodeURIComponent(target)}`
}
