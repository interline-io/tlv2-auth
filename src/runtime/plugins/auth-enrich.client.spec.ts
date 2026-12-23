import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createError } from 'h3'

const config = { public: { tlv2: { requireLogin: true } } }
const state = new Map<string, { value: any }>()
const navigateTo = vi.fn()
let middleware: () => Promise<unknown>

vi.mock('#imports', () => ({
  addRouteMiddleware: (_name: string, fn: typeof middleware) => { middleware = fn },
  createError,
  defineNuxtPlugin: (setup: () => void) => setup,
  navigateTo,
  useRoute: () => ({ fullPath: '/' }),
  useRuntimeConfig: () => config,
  useState: (key: string, init?: () => any) => {
    if (!state.has(key)) {
      state.set(key, { value: init?.() })
    }
    return state.get(key)
  },
}))

const { default: plugin } = await import('./auth-enrich.client')

const user = { sub: 'u1' }
const degraded = { sub: 'u1', tlv2_degraded: true }

// Loads a page whose session lookup answers `session`, and returns where the
// middleware sent the browser or the status of the error it returned. Only
// sessionStorage outlives a load.
async function load (session: Record<string, any> | null, { resolvedBySsr = false } = {}) {
  state.clear()
  if (resolvedBySsr) {
    state.set('tlv2_auth_resolved', { value: true })
  }
  navigateTo.mockClear()
  vi.stubGlobal('$fetch', async () => session)
  ;(plugin as () => void)()
  const result = await middleware() as { statusCode?: number } | undefined
  return navigateTo.mock.calls[0]?.[0].split('?')[0] ?? result?.statusCode
}

beforeEach(() => {
  const storage = new Map<string, string>()
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('requireLogin', () => {
  it('stops after five logins in a row without a session, and starts over on reload', async () => {
    for (let i = 0; i < 5; i++) {
      expect(await load(null)).toBe('/auth/login')
    }
    expect(await load(null)).toBe(401)
    expect(await load(null)).toBe('/auth/login')
  })

  it.each([
    ['fetched', {}],
    ['resolved by SSR', { resolvedBySsr: true }],
  ])('allows five more logins after a healthy session, %s', async (_, options) => {
    await load(null)
    expect(await load(user, options)).toBeUndefined()
    for (let i = 0; i < 5; i++) {
      expect(await load(null)).toBe('/auth/login')
    }
  })

  it('stops when every login ends in a degraded session', async () => {
    for (let i = 0; i < 5; i++) {
      expect(await load(null)).toBe('/auth/login')
      expect(await load(degraded)).toBe('/auth/logout-local')
    }
    expect(await load(null)).toBe(401)
  })
})
