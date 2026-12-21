// Resolves an app route, such as `/auth/login?x=1`, under the app's base URL, as
// auth0-nuxt does for its callback route, so an app served under a path keeps it.
export function appUrl (path: string, baseUrl: string): string {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
  return new URL(path.replace(/^\/+/, ''), base).toString()
}

// Resolves a redirect target against the app's base URL and returns it only if
// it stays on the same origin; otherwise undefined. Matches auth0-nuxt's
// (unexported) toSafeRedirect, so a login completed by tlv2-auth's callback
// middleware lands where auth0-nuxt's own callback handler would send it. A
// leading slash is dropped so the target resolves under the base URL's path.
export function toSafeRedirect (target: string, baseUrl: string): string | undefined {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
  const relative = target.startsWith('/') ? target.slice(1) : target
  let url: URL
  try {
    url = new URL(relative, base)
  } catch (err) {
    console.warn(`[tlv2-auth] ignoring unparseable redirect target: ${(err as Error).message}`)
    return undefined
  }
  return url.origin === new URL(base).origin ? url.toString() : undefined
}
