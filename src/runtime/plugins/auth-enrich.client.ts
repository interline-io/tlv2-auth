import type { Plugin } from '#app'
import { createError, defineNuxtPlugin, addRouteMiddleware, useState, useRuntimeConfig } from '#imports'
import { useLogin } from '../composables/useLogin'
import { useLogoutLocal } from '../composables/useLogoutLocal'
import { DEFAULT_AUTH_PREFIX } from '../util/defaults'

// Automatic logins since the last healthy session. It's in sessionStorage to
// survive the auth0 round-trip.
const REAUTH_KEY = 'tlv2_reauth_attempts'
// How many of them requireLogin starts before giving up. Tabs that sign in at the
// same time spoil each other's logins, so a few can fail in a row.
const MAX_LOGINS = 5

const plugin: Plugin = defineNuxtPlugin(() => {
  addRouteMiddleware('auth-enrich', async () => {
    // Resolve auth state once per page load (SSR seeds it, or we fetch below);
    // a reload picks up new roles or a changed session. Roles are UI-gating only
    // — the server enforces real permissions — so a stale view until reload is fine.
    const resolved = useState<boolean>('tlv2_auth_resolved', () => false)
    if (resolved.value) {
      sessionStorage.removeItem(REAUTH_KEY)
      return
    }

    const auth0User = useState<Record<string, any> | undefined>('auth0_user')
    const me = useState<Record<string, any> | undefined>('tlv2_user_me', () => undefined)
    const config = useRuntimeConfig()

    // Fetch the session for the enriched `me` / degraded state. If the endpoint
    // is unreachable, leave unresolved so the next navigation retries rather than
    // flashing a logged-out UI on a transient blip.
    try {
      const authPrefix = config.public.tlv2?.authPrefix || DEFAULT_AUTH_PREFIX
      const session = await $fetch(`${authPrefix}/session`)
      auth0User.value = session || undefined
    } catch (e) {
      console.warn('[tlv2-auth] Failed to fetch session:', e)
      return
    }

    if (!auth0User.value) {
      // Not logged in.
      me.value = undefined
      if (config.public.tlv2?.requireLogin) {
        const logins = Number(sessionStorage.getItem(REAUTH_KEY)) || 0
        if (logins >= MAX_LOGINS) {
          // A login that keeps failing would loop through auth0. Show an error
          // instead, and let a reload start over.
          sessionStorage.removeItem(REAUTH_KEY)
          return createError({ statusCode: 401, statusMessage: 'Sign-in didn\'t complete', message: 'Reload the page to try again.', fatal: true })
        }
        sessionStorage.setItem(REAUTH_KEY, String(logins + 1))
        return useLogin(null)
      }
      sessionStorage.removeItem(REAUTH_KEY)
      resolved.value = true
      return
    }

    // Degraded (logged in, no usable token): recover once via a silent re-login,
    // else log out locally. The one-shot guard (which survives the auth0 round-trip)
    // bounds it to a single re-login so it can't loop.
    if (auth0User.value.tlv2_degraded) {
      if (!sessionStorage.getItem(REAUTH_KEY)) {
        sessionStorage.setItem(REAUTH_KEY, '1')
        return useLogin(null)
      }
      return useLogoutLocal()
    }

    me.value = auth0User.value.tlv2_me
    sessionStorage.removeItem(REAUTH_KEY)
    // Resolve after one fetch per page load, whether or not `me` came back.
    // Roles are UI-gating only and refresh on reload, so a failed/timed-out
    // enrichment shows no roles until the next reload — rather than refetching
    // /session on every navigation, which a permanent failure (no backend) would.
    resolved.value = true
  }, {
    global: true
  })
})
export default plugin
