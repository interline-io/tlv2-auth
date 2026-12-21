import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createApp, defineEventHandler, toWebHandler } from 'h3'

const config: { value: Record<string, any> } = { value: {} }
const completeInteractiveLogin = vi.fn()
const auth0Disabled = { value: false }

vi.mock('#imports', () => ({
  useRuntimeConfig: () => config.value,
  useAuth0: () => ({ completeInteractiveLogin }),
}))

const { default: middleware } = await import('./auth-callback')

const APP_BASE_URL = 'https://app.example'

// Errors that escape the handlers, as unhandled 500s.
const errors: Error[] = []
const app = createApp({ onError: (e) => { errors.push(e) } })
// What auth0-nuxt's request hook and tlv2-auth's auth0-init plugin set up.
app.use(defineEventHandler((event) => {
  event.context.auth0ClientOptions = { appBaseUrl: APP_BASE_URL }
  event.context.auth0Disabled = auth0Disabled.value
}))
app.use(middleware)
// Stands in for auth0-nuxt's callback handler and every later route.
app.use(defineEventHandler(() => 'passed through'))
const fetchApp = toWebHandler(app)

async function get (path: string, method = 'GET') {
  const res = await fetchApp(new Request(`${APP_BASE_URL}${path}`, { method, redirect: 'manual' }))
  return { status: res.status, location: res.headers.get('location'), body: await res.text() }
}

class MissingTransactionError extends Error {
  code = 'missing_transaction_error'
  constructor () {
    super('The transaction is missing.')
    this.name = 'MissingTransactionError'
  }
}

describe('auth-callback middleware', () => {
  let warn: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    config.value = { public: { tlv2: { authPrefix: '/auth' } } }
    auth0Disabled.value = false
    completeInteractiveLogin.mockReset()
    errors.length = 0
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('leaves other paths and methods alone', async () => {
    expect((await get('/auth/login')).body).toBe('passed through')
    expect((await get('/auth/callback?code=c&state=s', 'POST')).body).toBe('passed through')
    expect(completeInteractiveLogin).not.toHaveBeenCalled()
  })

  it('redirects a declined login home and logs the reason', async () => {
    const res = await get('/auth/callback?error=access_denied&error_description=User%20declined')
    expect(res).toMatchObject({ status: 302, location: '/' })
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"access_denied": User declined'))
    expect(completeInteractiveLogin).not.toHaveBeenCalled()
  })

  it.each([
    ['no query', '/auth/callback'],
    ['no state', '/auth/callback?code=c'],
    ['no code', '/auth/callback?state=s'],
  ])('redirects a callback with %s home without calling auth0', async (_, path) => {
    const res = await get(path)
    expect(res).toMatchObject({ status: 302, location: '/' })
    expect(completeInteractiveLogin).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
  })

  it('redirects home without calling auth0 when auth0 is not configured', async () => {
    auth0Disabled.value = true
    const res = await get('/auth/callback?code=c&state=s')
    expect(res).toMatchObject({ status: 302, location: '/' })
    expect(completeInteractiveLogin).not.toHaveBeenCalled()
  })

  it('completes the login and redirects to the same-origin returnTo', async () => {
    completeInteractiveLogin.mockResolvedValue({ appState: { returnTo: '/maps/1?tab=2' } })
    const res = await get('/auth/callback?code=c&state=s')
    expect(res).toMatchObject({ status: 302, location: `${APP_BASE_URL}/maps/1?tab=2` })
    expect(completeInteractiveLogin).toHaveBeenCalledWith(new URL(`${APP_BASE_URL}/auth/callback?code=c&state=s`))
  })

  it.each([
    ['no appState', undefined],
    ['no returnTo', { appState: {} }],
    ['a cross-origin returnTo', { appState: { returnTo: 'https://other.example/' } }],
  ])('redirects to the app base URL after a login with %s', async (_, result) => {
    completeInteractiveLogin.mockResolvedValue(result ?? {})
    const res = await get('/auth/callback?code=c&state=s')
    expect(res).toMatchObject({ status: 302, location: APP_BASE_URL })
  })

  it('redirects home and logs the error when the login cannot complete', async () => {
    completeInteractiveLogin.mockRejectedValue(new MissingTransactionError())
    const res = await get('/auth/callback?code=secret-code&state=s')
    expect(res).toMatchObject({ status: 302, location: '/' })
    expect(errors).toEqual([])
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('MissingTransactionError [missing_transaction_error]: The transaction is missing.'))
    expect(warn).not.toHaveBeenCalledWith(expect.stringContaining('secret-code'))
  })

  it('uses a configured auth prefix', async () => {
    config.value = { public: { tlv2: { authPrefix: '/login' } } }
    expect((await get('/auth/callback')).body).toBe('passed through')
    expect(await get('/login/callback')).toMatchObject({ status: 302, location: '/' })
  })
})
