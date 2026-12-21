import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createApp, defineEventHandler, toWebHandler } from 'h3'

const config: { value: Record<string, any> } = { value: {} }
const auth0Disabled = { value: false }
const appBaseUrl = { value: '' }

vi.mock('#imports', () => ({ useRuntimeConfig: () => config.value }))

const { default: handler } = await import('./error.get')

const ORIGIN = 'https://app.example'

const app = createApp()
app.use(defineEventHandler((event) => {
  event.context.auth0ClientOptions = { appBaseUrl: appBaseUrl.value }
  event.context.auth0Disabled = auth0Disabled.value
}))
app.use(handler)
const fetchApp = toWebHandler(app)

async function page (query: string) {
  const res = await fetchApp(new Request(`${ORIGIN}/auth/error${query}`))
  return { status: res.status, headers: res.headers, html: await res.text() }
}

describe('sign-in error page', () => {
  beforeEach(() => {
    config.value = { public: { tlv2: { authPrefix: '/auth' } } }
    auth0Disabled.value = false
    appBaseUrl.value = ORIGIN
  })

  it('serves an HTML page that browsers and crawlers do not keep', async () => {
    const res = await page('?reason=failed')
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('text/html; charset=utf-8')
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(res.headers.get('x-robots-tag')).toBe('noindex')
    expect(res.html).toContain('<h1>Sign-in didn\'t complete</h1>')
  })

  it('offers to try again after a failed login', async () => {
    const { html } = await page('?reason=failed')
    expect(html).toContain('Something went wrong while signing in.')
    expect(html).toContain(`<a class="button" href="${ORIGIN}/auth/login">Try again</a>`)
    expect(html).not.toContain('another account')
  })

  it('also offers another account after a refused login', async () => {
    const { html } = await page('?reason=denied')
    expect(html).toContain('Sign-in was cancelled, or this account doesn&#39;t have access.')
    expect(html).toContain(`<a class="button" href="${ORIGIN}/auth/login">Try again</a>`)
    expect(html).toContain(`<a href="${ORIGIN}/auth/logout">Sign in with another account</a>`)
  })

  it.each([
    ['no reason', ''],
    ['an unknown reason', '?reason=<script>'],
  ])('shows the failed-login text for %s', async (_, query) => {
    const { html } = await page(query)
    expect(html).toContain('Something went wrong while signing in.')
    expect(html).not.toContain('<script>')
  })

  it('shows a reference only when it has the form the middleware makes', async () => {
    expect((await page('?reason=failed&ref=0a1b2c3d')).html).toContain('Reference: 0a1b2c3d')
    for (const ref of ['<script>x</script>', 'Call%20555-0100', '0A1B2C3D', '0a1b2c3d0', 'xyz']) {
      const { html } = await page(`?reason=failed&ref=${ref}`)
      expect(html).not.toContain('Reference:')
      expect(html).not.toContain('<script>x')
      expect(html).not.toContain('555-0100')
    }
  })

  it('never shows text from the query', async () => {
    const { html } = await page('?reason=failed&error_description=Your%20account%20is%20locked&message=hello')
    expect(html).not.toContain('locked')
    expect(html).not.toContain('hello')
  })

  it('keeps the links under the app base URL and the auth prefix', async () => {
    appBaseUrl.value = `${ORIGIN}/base`
    config.value = { public: { tlv2: { authPrefix: '/login' } } }
    const { html } = await page('?reason=denied')
    expect(html).toContain(`href="${ORIGIN}/base/login/login"`)
    expect(html).toContain(`href="${ORIGIN}/base/login/logout"`)
  })

  it('links from the host root when auth0 is not configured', async () => {
    auth0Disabled.value = true
    appBaseUrl.value = 'http://localhost:3000'
    const { html } = await page('?reason=denied')
    expect(html).toContain('href="/auth/login"')
    expect(html).toContain('href="/auth/logout"')
  })
})
