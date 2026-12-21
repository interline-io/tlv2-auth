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
}

/** The page's HTML: fixed text, links to sign in again, and the reference if there is one. */
export function renderLoginErrorPage ({ reason, ref, loginUrl, logoutUrl }: LoginErrorPage): string {
  const anotherAccount = reason === 'denied'
    ? `\n<p><a href="${escapeHtml(logoutUrl)}">Sign in with another account</a></p>`
    : ''
  const reference = ref ? `\n<p class="ref">Reference: ${escapeHtml(ref)}</p>` : ''
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Sign-in didn't complete</title>
<style>
body { font-family: system-ui, sans-serif; max-width: 32rem; margin: 15vh auto; padding: 0 1rem; color: #222; }
a.button { display: inline-block; padding: 0.5rem 1rem; border-radius: 4px; background: #3b5bdb; color: #fff; text-decoration: none; }
.ref { color: #666; font-size: 0.875rem; }
</style>
</head>
<body>
<h1>Sign-in didn't complete</h1>
<p>${escapeHtml(MESSAGES[reason])}</p>
<p><a class="button" href="${escapeHtml(loginUrl)}">Try again</a></p>${anotherAccount}${reference}
</body>
</html>
`
}
