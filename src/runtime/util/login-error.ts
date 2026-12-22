// The sign-in error page: what the callback middleware sends a failed login to,
// and what <authPrefix>/error renders. The page shows fixed text for one of two
// reasons and never the error itself: auth0's error names and reasons describe
// configuration, and the `error_description` in a callback URL is text anyone
// can put there. A short reference, logged with the error, lets support find it.

export type LoginErrorReason = 'denied' | 'failed'

// auth0's `error` codes for a login the user or a rule refused. Any other code,
// and any failure to complete the login, is 'failed'.
const DENIED_ERRORS = new Set(['access_denied', 'unauthorized'])

export function loginErrorReason (error: unknown): LoginErrorReason {
  return typeof error === 'string' && DENIED_ERRORS.has(error) ? 'denied' : 'failed'
}

const REF_PATTERN = /^[0-9a-f]{8}$/

/** A random reference to log with a failed login and show on its error page. */
export function newLoginErrorRef (): string {
  return globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 8)
}

/** The reference from the page's query, only if it has the form newLoginErrorRef makes. */
export function validLoginErrorRef (ref: unknown): string | undefined {
  return typeof ref === 'string' && REF_PATTERN.test(ref) ? ref : undefined
}

const MESSAGES: Record<LoginErrorReason, string> = {
  denied: 'Sign-in was cancelled, or this account doesn\'t have access.',
  failed: 'Something went wrong while signing in.',
}

function escapeHtml (value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export interface LoginErrorPage {
  reason: LoginErrorReason
  ref?: string
  /** Starts a new login. */
  loginUrl: string
  /** Signs out of auth0 too, so the next login can use another account. */
  logoutUrl: string
  /** The app's stylesheets, which style the page's Bulma classes. */
  stylesheets?: string[]
}

// For a dev server, which has no app stylesheet files to link: just enough for
// the page to read clearly.
const FALLBACK_STYLES = `body { margin: 0; font-family: system-ui, sans-serif; line-height: 1.5; color: #363636; }
.section { padding: 3rem 1.5rem; }
.container { max-width: 40rem; margin: 0 auto; }
.title { margin: 0 0 1.5rem; font-size: 2rem; }
.block { margin: 0 0 1.5rem; }
.button { display: inline-block; padding: 0.5em 1em; border-radius: 0.375rem; background: #485fc7; color: #fff; text-decoration: none; }
.help { margin: 0; color: #7a7a7a; font-size: 0.75rem; }`

/**
 * The page's HTML: fixed text, links to sign in again, and the reference if
 * there is one, in Bulma's markup. The app's stylesheets style it: Bulma itself
 * comes from the app, which is why tlv2-auth doesn't depend on it. They're
 * linked as the app's HTML shell links them, `crossorigin` included, so the
 * browser can reuse its cached copies.
 */
export function renderLoginErrorPage ({ reason, ref, loginUrl, logoutUrl, stylesheets = [] }: LoginErrorPage): string {
  const styles = stylesheets.length
    ? stylesheets.map(href => `<link rel="stylesheet" href="${escapeHtml(href)}" crossorigin>`).join('\n')
    : `<style>\n${FALLBACK_STYLES}\n</style>`
  const anotherAccount = reason === 'denied'
    ? `\n<p class="block"><a href="${escapeHtml(logoutUrl)}">Sign in with another account</a></p>`
    : ''
  const reference = ref ? `\n<p class="help">Reference: ${escapeHtml(ref)}</p>` : ''
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Sign-in didn't complete</title>
${styles}
</head>
<body>
<section class="section">
<div class="container is-max-tablet">
<h1 class="title">Sign-in didn't complete</h1>
<p class="block">${escapeHtml(MESSAGES[reason])}</p>
<p class="block"><a class="button is-link" href="${escapeHtml(loginUrl)}">Try again</a></p>${anotherAccount}${reference}
</div>
</section>
</body>
</html>
`
}
