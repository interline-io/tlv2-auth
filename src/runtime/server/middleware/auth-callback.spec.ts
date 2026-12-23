import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createApp, defineEventHandler, toWebHandler } from 'h3'
import type { H3Error } from 'h3'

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

// Errors the handlers throw, which Nuxt's error handler would show on the app's
// error page.
const errors: H3Error[] = []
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

// The sign-in error a failed login throws, and the reference it shows.
function signInError () {
  expect(errors).toHaveLength(1)
  const error = errors[0]!
  expect(error).toMatchObject({ statusCode: 400, statusMessage: 'Sign-in didn\'t complete', unhandled: false })
  const ref = error.message.match(/^Sign-in was cancelled or couldn't be completed\. Go to the home page to try again\. Reference: ([0-9a-f]{8})$/)?.[1]
  expect(ref).toBeDefined()
  return { error, ref: ref! }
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
  const warning = () => warn.mock.calls[0]![0] as string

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

  it('answers a declined login with a 400 sign-in error, and logs the reason with the same reference', async () => {
    const res = await get('/auth/callback?error=access_denied&error_description=User%20declined')
    expect(res.status).toBe(400)
    const { error, ref } = signInError()
    expect(error.message).not.toContain('User declined')
    expect(res.body).not.toContain('User declined')
    expect(warning()).toContain(`"access_denied": "User declined" [ref ${ref}]`)
    expect(completeInteractiveLogin).not.toHaveBeenCalled()
  })

  it('logs the error values escaped, on one line', async () => {
    await get('/auth/callback?error=x&error_description=ok%0A%5Btlv2-auth%5D%20fake')
    expect(warning()).not.toContain('\n')
    expect(warning()).toContain('"ok\\n[tlv2-auth] fake"')
  })

  it.each([
    ['no query', '/auth/callback'],
    ['only a state', '/auth/callback?state=s'],
    ['an empty code', '/auth/callback?code='],
  ])('redirects a callback with %s home without calling auth0 or logging', async (_, path) => {
    const res = await get(path)
    expect(res).toMatchObject({ status: 302, location: `${ORIGIN}/` })
    expect(completeInteractiveLogin).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
    expect(errors).toEqual([])
  })

  it('redirects to the host root without calling auth0 when auth0 is not configured', async () => {
    auth0Disabled.value = true
    appBaseUrl.value = 'http://localhost:3000'
    expect(await get('/auth/callback?code=c')).toMatchObject({ status: 302, location: '/' })
    expect(completeInteractiveLogin).not.toHaveBeenCalled()
  })

  it('completes a login that returns only a code, and redirects to the same-origin returnTo', async () => {
    completeInteractiveLogin.mockResolvedValue({ appState: { returnTo: '/maps/1?tab=2' } })
    const res = await get('/auth/callback?code=c')
    expect(res).toMatchObject({ status: 302, location: `${ORIGIN}/maps/1?tab=2` })
    expect(completeInteractiveLogin).toHaveBeenCalledWith(new URL(`${ORIGIN}/auth/callback?code=c`))
    expect(warn).not.toHaveBeenCalled()
  })

  it('handles the callback path with a trailing slash, which the router also sends to auth0-nuxt', async () => {
    completeInteractiveLogin.mockResolvedValue({})
    expect(await get('/auth/callback/?code=c')).toMatchObject({ status: 302, location: ORIGIN })
    expect(completeInteractiveLogin).toHaveBeenCalledTimes(1)
    expect(await get('/auth/callback/')).toMatchObject({ status: 302, location: `${ORIGIN}/` })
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

  it('answers a login that cannot complete with a 400 sign-in error, and logs the error and its cause with the same reference', async () => {
    completeInteractiveLogin.mockRejectedValue(new TokenByCodeError({
      error: 'invalid_client',
      error_description: 'Unauthorized',
      mfa_token: 'secret-mfa-token',
    }))
    const res = await get('/auth/callback?code=secret-code')
    expect(res.status).toBe(400)
    const { error, ref } = signInError()
    expect(error.message).not.toContain('invalid_client')
    expect(res.body).not.toContain('invalid_client')
    expect(warning()).toContain(`TokenByCodeError [token_by_code_error]: There was an error while trying to request a token.; cause: invalid_client: Unauthorized) [ref ${ref}]`)
    expect(warning()).not.toContain('secret-code')
    expect(warning()).not.toContain('secret-mfa-token')
  })

  it('logs an error without a cause as it is', async () => {
    completeInteractiveLogin.mockRejectedValue(Object.assign(new Error('The transaction is missing.'), {
      name: 'MissingTransactionError',
      code: 'missing_transaction_error',
    }))
    await get('/auth/callback?code=c')
    expect(warning()).toContain('(MissingTransactionError [missing_transaction_error]: The transaction is missing.)')
  })

  it('gives each failed login its own reference', async () => {
    completeInteractiveLogin.mockRejectedValue(new Error('failed'))
    await get('/auth/callback?code=c')
    const first = signInError().ref
    errors.length = 0
    await get('/auth/callback?code=c')
    expect(signInError().ref).not.toBe(first)
  })

  it('stays under the app base URL when the app is served under a path', async () => {
    appBaseUrl.value = `${ORIGIN}/base`
    expect((await get('/auth/callback')).location).toBe(`${ORIGIN}/base/`)
  })

  it('uses a configured auth prefix', async () => {
    config.value = { public: { tlv2: { authPrefix: '/login' } } }
    expect((await get('/auth/callback')).body).toBe('passed through')
    expect(await get('/login/callback')).toMatchObject({ status: 302, location: `${ORIGIN}/` })
    expect((await get('/login/callback?error=access_denied')).status).toBe(400)
  })
})
