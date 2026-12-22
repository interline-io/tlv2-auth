import type { H3Event } from 'h3'
import { defineEventHandler, getQuery, sendRedirect, setResponseHeaders, setResponseStatus } from 'h3'
// @ts-expect-error useAuth0 is added to #imports by @auth0/auth0-nuxt via addServerImportsDir
import { useAuth0, useRuntimeConfig } from '#imports'
import { DEFAULT_AUTH_PREFIX } from '../../util/defaults'
import { newLoginErrorRef, renderLoginErrorPage } from '../../util/login-error'
import { appUrl, toSafeRedirect } from '../../util/redirect'

// Completes the login callback here, ahead of auth0-nuxt's callback handler,
// which calls completeInteractiveLogin without catching its errors: a callback
// it can't complete (a missing or expired transaction cookie, a code that was
// already used) would otherwise be an unhandled 500. Responding here ends the
// request, so auth0-nuxt's handler only runs if this one is removed.
//
// - `?error=...` (a declined or refused login at auth0): log it and show the
//   sign-in error page.
// - No `code`, or auth0 not configured: there is no login to complete, as for
//   a crawled or bookmarked callback URL, so redirect home without calling
//   auth0. auth0 returns only a `code`: the login uses PKCE, not a `state`.
// - Otherwise complete the login; on success redirect to the same-origin
//   returnTo, as auth0-nuxt does, and on failure log and show the error page.
//
// The error page is this response, not a redirect home: with requireLogin,
// home would start another login at once, and a failure that repeats (a wrong
// client secret, blocked cookies, a rule that refuses the user) would loop
// through auth0 without end. The log line and the page share a reference.
export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event)
  const authPrefix = config.public?.tlv2?.authPrefix || DEFAULT_AUTH_PREFIX
  // The router ignores a trailing slash, so /auth/callback/ reaches auth0-nuxt's
  // handler too.
  const path = (event.path || '').split('?')[0]!.replace(/\/+$/, '')
  if (event.method !== 'GET' || path !== `${authPrefix}/callback`) {
    return
  }
  const query = getQuery(event)
  if (query.error) {
    const ref = newLoginErrorRef()
    const desc = query.error_description
    console.warn(`[tlv2-auth] login callback returned ${JSON.stringify(query.error)}${desc ? `: ${JSON.stringify(desc)}` : ''} [ref ${ref}]; showing the sign-in error page`)
    return errorPage(event, authPrefix, ref)
  }
  if (!query.code || event.context.auth0Disabled) {
    return sendRedirect(event, appRoute(event, '/'))
  }

  const { appBaseUrl } = event.context.auth0ClientOptions
  const auth0 = useAuth0(event)
  const callbackUrl = new URL(event.node.req.url as string, appBaseUrl)
  let appState: { returnTo?: string } | undefined
  try {
    ({ appState } = await auth0.completeInteractiveLogin(callbackUrl))
  } catch (err) {
    const ref = newLoginErrorRef()
    console.warn(`[tlv2-auth] login callback could not complete the login (${describeError(err)}) [ref ${ref}]; showing the sign-in error page`)
    return errorPage(event, authPrefix, ref)
  }
  const returnTo = appState?.returnTo ? toSafeRedirect(appState.returnTo, appBaseUrl) : undefined
  return sendRedirect(event, returnTo ?? appBaseUrl)
})

// An app route under the app's base URL, so an app served under a path stays in
// it. Without auth0 configured, its options hold a placeholder base URL, so the
// route resolves from the host root.
function appRoute (event: H3Event, path: string): string {
  const base = event.context.auth0Disabled ? undefined : event.context.auth0ClientOptions?.appBaseUrl
  return base ? appUrl(path, base) : path
}

// A 400 with the sign-in error page, which the browser and crawlers don't keep.
// It's served here, outside the app, so the app's requireLogin plugin doesn't
// run and start another login.
function errorPage (event: H3Event, authPrefix: string, ref: string): string {
  setResponseStatus(event, 400)
  setResponseHeaders(event, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'x-robots-tag': 'noindex',
  })
  return renderLoginErrorPage({
    ref,
    loginUrl: appRoute(event, `${authPrefix}/login`),
    logoutUrl: appRoute(event, `${authPrefix}/logout`),
  })
}

// The error's class, code and message, and the reason auth0 gave in its cause
// (auth0's errors keep the token endpoint's `error` and `error_description`
// there, and some keep only a generic message of their own). Leaves out the
// callback URL, whose query holds the authorization code, and the rest of the
// cause, which can hold an MFA token.
function describeError (err: unknown): string {
  if (!(err instanceof Error)) {
    return String(err)
  }
  const { code, cause } = err as Error & { code?: unknown, cause?: { error?: unknown, error_description?: unknown, message?: unknown } }
  let text = `${err.name}${code ? ` [${code}]` : ''}: ${err.message}`
  if (cause && typeof cause === 'object') {
    const reason = [cause.error, cause.error_description].filter(Boolean).join(': ') || cause.message
    if (reason && reason !== err.message) {
      text += `; cause: ${reason}`
    }
  }
  return text
}
