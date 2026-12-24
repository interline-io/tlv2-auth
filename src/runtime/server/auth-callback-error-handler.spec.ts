import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createApp, createRouter, defineEventHandler, toWebHandler } from 'h3'

vi.mock('#imports', () => ({ useRuntimeConfig: () => ({ public: { auth0: {}, tlv2: { authPrefix: '/auth' } } }) }))

const { default: handler } = await import('./auth-callback-error-handler')
// The package doesn't export its routes. These are the real ones, on the real auth0
// client, so an upgrade that changes what they throw fails here.
const { default: auth0Login } = await import('../../../node_modules/@auth0/auth0-nuxt/dist/runtime/server/api/auth/login.get.js')
const { default: auth0Callback } = await import('../../../node_modules/@auth0/auth0-nuxt/dist/runtime/server/api/auth/callback.get.js')

const app = createApp({ onError: (error, event) => handler(error, event, { defaultHandler: vi.fn() }) })
app.use(defineEventHandler((event) => {
  event.context.auth0ClientOptions = { domain: 'auth0.example', clientId: 'id', clientSecret: 'secret', appBaseUrl: 'https://app.example', sessionSecret: 'session-secret' }
}))
app.use(createRouter()
  .get('/auth/login', auth0Login)
  .get('/auth/callback', auth0Callback)
  .get('/api/other', auth0Callback))
const fetchApp = toWebHandler(app)

async function get (path: string, cookie = '') {
  const res = await fetchApp(new Request(`https://app.example${path}`, { headers: { cookie } }))
  return { status: res.status, location: res.headers.get('location'), cookie: res.headers.getSetCookie().map(c => c.split(';')[0]).join('; ') }
}

// Starts a login, then loads its callback while Auth0 answers the code exchange
// with `error`.
async function failExchange (status: number, error: string) {
  vi.stubGlobal('fetch', async (url: string | URL) => String(url).includes('/.well-known/')
    ? Response.json({ issuer: 'https://auth0.example/', authorization_endpoint: 'https://auth0.example/authorize', token_endpoint: 'https://auth0.example/oauth/token' })
    : Response.json({ error, error_description: 'failed' }, { status }))
  const login = await get('/auth/login')
  expect(login.location).toContain('https://auth0.example/authorize')
  return get('/auth/callback?code=abc', login.cookie)
}

describe('auth callback error handler', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it.each(['/auth/callback', '/auth/callback?code=junk', '/auth/callback/?code=junk'])('redirects %s home, with no login in progress', async (path) => {
    expect(await get(path)).toMatchObject({ status: 302, location: '/' })
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('missing_transaction_error'))
  })

  it('redirects home when Auth0 rejects the code', async () => {
    expect(await failExchange(403, 'invalid_grant')).toMatchObject({ status: 302, location: '/' })
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('invalid_grant'))
  })

  it('leaves another failed exchange an error', async () => {
    expect(await failExchange(401, 'invalid_client')).toMatchObject({ status: 401, location: null })
  })

  it('leaves the same failure on another route an error', async () => {
    expect(await get('/api/other')).toMatchObject({ status: 500, location: null })
  })
})
