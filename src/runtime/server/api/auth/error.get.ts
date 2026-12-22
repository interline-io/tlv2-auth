import { defineEventHandler, getQuery, setResponseHeaders } from 'h3'
import { useRuntimeConfig } from '#imports'
// @ts-expect-error a virtual module that src/module.ts adds with addServerTemplate
import appStylesheets from '#tlv2-auth/app-stylesheets.mjs'
import { buildAssetUrl } from '../../../util/app-stylesheets'
import { DEFAULT_AUTH_PREFIX } from '../../../util/defaults'
import { renderLoginErrorPage, validLoginErrorRef } from '../../../util/login-error'
import type { LoginErrorReason } from '../../../util/login-error'
import { appUrl } from '../../../util/redirect'

// The sign-in error page that the callback middleware sends a failed login to.
// It's served here rather than by the app so that an app with requireLogin
// doesn't start another login as soon as it loads, which, for a failure that
// repeats, would loop through auth0 without end. It links the app's own entry
// stylesheets (none on a dev server) but runs none of the app's scripts.
export default defineEventHandler((event) => {
  const config = useRuntimeConfig(event)
  const authPrefix = config.public?.tlv2?.authPrefix || DEFAULT_AUTH_PREFIX
  const query = getQuery(event)
  const reason: LoginErrorReason = query.reason === 'denied' ? 'denied' : 'failed'
  // Without auth0 configured, its options hold a placeholder base URL.
  const appBaseUrl: string | undefined = event.context.auth0Disabled
    ? undefined
    : event.context.auth0ClientOptions?.appBaseUrl
  const route = (path: string) => (appBaseUrl ? appUrl(path, appBaseUrl) : path)
  setResponseHeaders(event, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'x-robots-tag': 'noindex',
  })
  return renderLoginErrorPage({
    reason,
    ref: validLoginErrorRef(query.ref),
    loginUrl: route(`${authPrefix}/login`),
    logoutUrl: route(`${authPrefix}/logout`),
    stylesheets: (appStylesheets as string[]).map(file => buildAssetUrl(file, config.app)),
  })
})
