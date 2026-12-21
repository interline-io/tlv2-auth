import { describe, it, expect, vi, afterEach } from 'vitest'
import { appUrl, toSafeRedirect } from './redirect'

describe('appUrl', () => {
  it.each([
    ['/auth/login', 'https://app.example', 'https://app.example/auth/login'],
    ['/auth/error?reason=failed', 'https://app.example/', 'https://app.example/auth/error?reason=failed'],
    ['/auth/login', 'https://app.example/base', 'https://app.example/base/auth/login'],
    ['//auth/login', 'https://app.example/base/', 'https://app.example/base/auth/login'],
  ])('resolves %s under %s', (path, base, expected) => {
    expect(appUrl(path, base)).toBe(expected)
  })
})

describe('toSafeRedirect', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it.each([
    ['/maps/1', 'https://app.example', 'https://app.example/maps/1'],
    ['maps/1?tab=2', 'https://app.example/', 'https://app.example/maps/1?tab=2'],
    ['/maps', 'https://app.example/base', 'https://app.example/base/maps'],
    ['https://app.example/maps', 'https://app.example', 'https://app.example/maps'],
    ['//other.example/x', 'https://app.example', 'https://app.example/other.example/x'],
  ])('keeps %s on %s', (target, base, expected) => {
    expect(toSafeRedirect(target, base)).toBe(expected)
  })

  it.each([
    ['https://other.example/maps', 'https://app.example'],
    ['http://app.example/maps', 'https://app.example'],
  ])('rejects %s', (target, base) => {
    expect(toSafeRedirect(target, base)).toBeUndefined()
  })

  it('rejects and warns on a target that does not parse', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(toSafeRedirect('/maps', 'not a url')).toBeUndefined()
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('unparseable redirect target'))
  })
})
