import type { Plugin } from '#app'
import { defineNuxtPlugin, addRouteMiddleware, useState, useRuntimeConfig } from '#imports'
import { useLogin } from '../composables/useLogin'
import { useLogoutLocal } from '../composables/useLogoutLocal'
import { DEFAULT_AUTH_PREFIX } from '../util/defaults'

const REAUTH_KEY = 'tlv2_reauth_attempts'

const plugin: Plugin = defineNuxtPlugin(() => {
  addRouteMiddleware('auth-enrich', async (to) => {
    const config = useRuntimeConfig()
    const authPrefix = config.public.tlv2?.authPrefix || DEFAULT_AUTH_PREFIX
    // Start no login on the sign-in error page, which the callback middleware
    // redirects a failed login to: with requireLogin, a failure that repeats
    // would otherwise loop through auth0 without end.
    if (to.path === `${authPrefix}/error`) {
      return
    }

    // Resolve auth state once per page load (SSR seeds it, or we fetch below);
    // a reload picks up new roles or a changed session. Roles are UI-gating only
    // — the server enforces real permissions — so a stale view until reload is fine.
    const resolved = useState<boolean>('tlv2_auth_resolved', () => false)
    if (resolved.value) {
      return
    }

    const auth0User = useState<Record<string, any> | undefined>('auth0_user')
    const me = useState<Record<string, any> | undefined>('tlv2_user_me', () => undefined)

    // Fetch the session for the enriched `me` / degraded state. If the endpoint
    // is unreachable, leave unresolved so the next navigation retries rather than
    // flashing a logged-out UI on a transient blip.
    try {
      const session = await $fetch(`${authPrefix}/session`)
      auth0User.value = session || undefined
    } catch (e) {
      console.warn('[tlv2-auth] Failed to fetch session:', e)
      return
    }

    if (!auth0User.value) {
      // Not logged in.
      me.value = undefined
      sessionStorage.removeItem(REAUTH_KEY)
      resolved.value = true
      if (config.public.tlv2?.requireLogin) {
        return useLogin(null)
      }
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
