import { defineEventHandler, getQuery, sendRedirect } from 'h3'
// @ts-expect-error useAuth0 is added to #imports by @auth0/auth0-nuxt via addServerImportsDir
import { useAuth0, useRuntimeConfig } from '#imports'
import { DEFAULT_AUTH_PREFIX } from '../../util/defaults'
import { toSafeRedirect } from '../../util/redirect'

// Completes the login callback here, ahead of auth0-nuxt's callback handler,
// which calls completeInteractiveLogin without catching its errors: a callback
// it can't complete (no code, a missing or expired transaction cookie, a code
// that was already used) would otherwise be an unhandled 500. Responding here
// ends the request, so auth0-nuxt's handler only runs if this one is removed.
//
// - `?error=...` (a declined or failed login at auth0): redirect home.
// - No `code` or `state`, or auth0 not configured: there is no login to
//   complete, so redirect home without calling auth0.
// - Otherwise complete the login; on success redirect to the same-origin
//   returnTo, as auth0-nuxt does, and on failure log and redirect home.
export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event)
  const authPrefix = config.public?.tlv2?.authPrefix || DEFAULT_AUTH_PREFIX
  if (event.method !== 'GET' || (event.path || '').split('?')[0] !== `${authPrefix}/callback`) {
    return
  }
  const query = getQuery(event)
  if (query.error) {
    const desc = query.error_description
    console.warn(`[tlv2-auth] login callback returned "${query.error}"${desc ? `: ${desc}` : ''} — redirecting home`)
    return sendRedirect(event, '/')
  }
  if (!query.code || !query.state || event.context.auth0Disabled) {
    return sendRedirect(event, '/')
  }

  const { appBaseUrl } = event.context.auth0ClientOptions
  const auth0 = useAuth0(event)
  const callbackUrl = new URL(event.node.req.url as string, appBaseUrl)
  let appState: { returnTo?: string } | undefined
  try {
    ({ appState } = await auth0.completeInteractiveLogin(callbackUrl))
  } catch (err) {
    console.warn(`[tlv2-auth] login callback could not complete the login (${describeError(err)}); redirecting home`)
    return sendRedirect(event, '/')
  }
  const returnTo = appState?.returnTo ? toSafeRedirect(appState.returnTo, appBaseUrl) : undefined
  return sendRedirect(event, returnTo ?? appBaseUrl)
})

// The error's class, code and message, without the callback URL, whose query
// holds the authorization code.
function describeError (err: unknown): string {
  if (!(err instanceof Error)) {
    return String(err)
  }
  const code = (err as Error & { code?: unknown }).code
  return `${err.name}${code ? ` [${code}]` : ''}: ${err.message}`
}
