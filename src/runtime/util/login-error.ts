// A short reference that ties a failed login's server log line to the sign-in
// error page, so support can find the line from what the user sees.

const REF_PATTERN = /^[0-9a-f]{8}$/

/** A random reference: 8 lowercase hex digits. */
export function newLoginErrorRef (): string {
  return globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 8)
}

/**
 * The reference from the error page's URL, only if it has the form
 * newLoginErrorRef makes. Anyone can put text in the URL, so the page shows
 * nothing else from it.
 */
export function validLoginErrorRef (ref: unknown): string | undefined {
  return typeof ref === 'string' && REF_PATTERN.test(ref) ? ref : undefined
}
