// The sign-in error page that the callback middleware shows for a login auth0
// refused or that couldn't complete. It shows fixed text and never the error
// itself, whose names and reasons describe configuration. A short reference,
// logged with the error, lets support find it.

/** A random reference to log with a failed login and show on its error page. */
export function newLoginErrorRef (): string {
  return globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 8)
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
  ref: string
  /** Starts a new login. */
  loginUrl: string
  /** Signs out of auth0 too, so the next login can use another account. */
  logoutUrl: string
}

/** The page's HTML: fixed text, links to sign in again, and the reference. */
export function renderLoginErrorPage ({ ref, loginUrl, logoutUrl }: LoginErrorPage): string {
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
<p>Sign-in was cancelled or couldn't be completed.</p>
<p><a class="button" href="${escapeHtml(loginUrl)}">Try again</a></p>
<p><a href="${escapeHtml(logoutUrl)}">Sign in with another account</a></p>
<p class="ref">Reference: ${escapeHtml(ref)}</p>
</body>
</html>
`
}
