import type { NitroErrorHandler } from 'nitropack/types'
import { sendRedirect } from 'h3'
import { useRuntimeConfig } from '#imports'
import { DEFAULT_AUTH_PREFIX } from '../util/defaults'

// Redirects a dead login callback home: one with no login in progress (a junk,
// reloaded or expired URL), or one whose code Auth0 rejects as used, expired or
// from another tab's login. Every other error falls through to the next handler.
const handler: NitroErrorHandler = (error, event) => {
  const authPrefix = useRuntimeConfig(event).public?.tlv2?.authPrefix || DEFAULT_AUTH_PREFIX
  // h3 wraps the error that auth0-nuxt lets through, as the cause. For a failed
  // code exchange, the cause is Auth0's OAuth error.
  const cause = error.cause as { code?: string, error?: string } | undefined
  const reason = cause?.error ?? cause?.code
  if ((reason !== 'missing_transaction_error' && reason !== 'invalid_grant') || !event.path.startsWith(`${authPrefix}/callback`)) {
    return
  }
  console.warn(`[tlv2-auth] dead login callback (${reason}) — redirecting home`)
  return sendRedirect(event, '/')
}
export default handler
