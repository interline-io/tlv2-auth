import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createApp, defineEventHandler, toWebHandler } from 'h3'

const config: { value: Record<string, any> } = { value: {} }
const completeInteractiveLogin = vi.fn()
const auth0Disabled = { value: false }
const appBaseUrl = { value: '' }

vi.mock('#imports', () => ({
  useRuntimeConfig: () => config.value,
  useAuth0: () => ({ completeInteractiveLogin }),
}))

const { default: middleware } = await import('./auth-callback')

const ORIGIN = 'https://app.example'

// Errors that escape the handlers, as unhandled 500s.
const errors: Error[] = []
const app = createApp({ onError: (e) => { errors.push(e) } })
// What auth0-nuxt's request hook and tlv2-auth's auth0-init plugin set up.
app.use(defineEventHandler((event) => {
  event.context.auth0ClientOptions = { appBaseUrl: appBaseUrl.value }
  event.context.auth0Disabled = auth0Disabled.value
}))
app.use(middleware)
// Stands in for auth0-nuxt's callback handler and every later route.
app.use(defineEventHandler(() => 'passed through'))
const fetchApp = toWebHandler(app)

async function get (path: string, method = 'GET') {
  const res = await fetchApp(new Request(`${ORIGIN}${path}`, { method, redirect: 'manual' }))
  return { status: res.status, location: res.headers.get('location'), body: await res.text() }
}

// Shaped like auth0-auth-js's ApiError: a generic message, the reason in cause.
class TokenByCodeError extends Error {
  code = 'token_by_code_error'
  constructor (cause: Record<string, unknown>) {
    super('There was an error while trying to request a token.', { cause })
    this.name = 'TokenByCodeError'
  }
}

describe('auth-callback middleware', () => {
  let warn: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    config.value = { public: { tlv2: { authPrefix: '/auth' } } }
    auth0Disabled.value = false
    appBaseUrl.value = ORIGIN
    completeInteractiveLogin.mockReset()
    errors.length = 0
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('leaves other paths and methods alone', async () => {
    expect((await get('/auth/login')).body).toBe('passed through')
    expect((await get('/auth/callbacks?code=c')).body).toBe('passed through')
    expect((await get('/auth/callback?code=c', 'POST')).body).toBe('passed through')
    expect(completeInteractiveLogin).not.toHaveBeenCalled()
  })

  it('redirects a declined login home and logs the reason', async () => {
    const res = await get('/auth/callback?error=access_denied&error_description=User%20declined')
    expect(res).toMatchObject({ status: 302, location: ORIGIN })
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"access_denied": "User declined"'))
    expect(completeInteractiveLogin).not.toHaveBeenCalled()
  })

  it('logs the error values escaped, on one line', async () => {
    await get('/auth/callback?error=x&error_description=ok%0A%5Btlv2-auth%5D%20fake')
    const line = warn.mock.calls[0]![0] as string
    expect(line).not.toContain('\n')
    expect(line).toContain('"ok\\n[tlv2-auth] fake"')
  })

  it.each([
    ['no query', '/auth/callback'],
    ['only a state', '/auth/callback?state=s'],
    ['an empty code', '/auth/callback?code='],
  ])('redirects a callback with %s home without calling auth0', async (_, path) => {
    const res = await get(path)
    expect(res).toMatchObject({ status: 302, location: ORIGIN })
    expect(completeInteractiveLogin).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
  })

  it('redirects to the host root without calling auth0 when auth0 is not configured', async () => {
    auth0Disabled.value = true
    appBaseUrl.value = 'http://localhost:3000'
    const res = await get('/auth/callback?code=c')
    expect(res).toMatchObject({ status: 302, location: '/' })
    expect(completeInteractiveLogin).not.toHaveBeenCalled()
  })

  it('completes a login that returns only a code, and redirects to the same-origin returnTo', async () => {
    completeInteractiveLogin.mockResolvedValue({ appState: { returnTo: '/maps/1?tab=2' } })
    const res = await get('/auth/callback?code=c')
    expect(res).toMatchObject({ status: 302, location: `${ORIGIN}/maps/1?tab=2` })
    expect(completeInteractiveLogin).toHaveBeenCalledWith(new URL(`${ORIGIN}/auth/callback?code=c`))
  })

  it('handles the callback path with a trailing slash, which the router also sends to auth0-nuxt', async () => {
    completeInteractiveLogin.mockResolvedValue({})
    expect(await get('/auth/callback/?code=c')).toMatchObject({ status: 302, location: ORIGIN })
    expect(completeInteractiveLogin).toHaveBeenCalledTimes(1)
    expect(await get('/auth/callback/')).toMatchObject({ status: 302, location: ORIGIN })
  })

  it.each([
    ['no appState', undefined],
    ['no returnTo', { appState: {} }],
    ['a cross-origin returnTo', { appState: { returnTo: 'https://other.example/' } }],
  ])('redirects to the app base URL after a login with %s', async (_, result) => {
    completeInteractiveLogin.mockResolvedValue(result ?? {})
    const res = await get('/auth/callback?code=c')
    expect(res).toMatchObject({ status: 302, location: ORIGIN })
  })

  it('redirects home and logs the error and its cause when the login cannot complete', async () => {
    completeInteractiveLogin.mockRejectedValue(new TokenByCodeError({
      error: 'invalid_client',
      error_description: 'Unauthorized',
      mfa_token: 'secret-mfa-token',
    }))
    const res = await get('/auth/callback?code=secret-code')
    expect(res).toMatchObject({ status: 302, location: ORIGIN })
    expect(errors).toEqual([])
    const line = warn.mock.calls[0]![0] as string
    expect(line).toContain('TokenByCodeError [token_by_code_error]: There was an error while trying to request a token.; cause: invalid_client: Unauthorized')
    expect(line).not.toContain('secret-code')
    expect(line).not.toContain('secret-mfa-token')
  })

  it('logs an error without a cause as it is', async () => {
    completeInteractiveLogin.mockRejectedValue(Object.assign(new Error('The transaction is missing.'), {
      name: 'MissingTransactionError',
      code: 'missing_transaction_error',
    }))
    await get('/auth/callback?code=c')
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('(MissingTransactionError [missing_transaction_error]: The transaction is missing.)'))
  })

  it('stays under the app base URL when the app is served under a path', async () => {
    appBaseUrl.value = `${ORIGIN}/base`
    completeInteractiveLogin.mockRejectedValue(new Error('failed'))
    expect(await get('/auth/callback?code=c')).toMatchObject({ status: 302, location: `${ORIGIN}/base` })
    expect(await get('/auth/callback?error=access_denied')).toMatchObject({ status: 302, location: `${ORIGIN}/base` })
  })

  it('uses a configured auth prefix', async () => {
    config.value = { public: { tlv2: { authPrefix: '/login' } } }
    expect((await get('/auth/callback')).body).toBe('passed through')
    expect(await get('/login/callback')).toMatchObject({ status: 302, location: ORIGIN })
  })
})
