import { describe, it, expect } from 'vitest'
import { loginErrorReason, newLoginErrorRef, renderLoginErrorPage, validLoginErrorRef } from './login-error'

describe('loginErrorReason', () => {
  it.each(['access_denied', 'unauthorized'])('counts %s as a refused login', (error) => {
    expect(loginErrorReason(error)).toBe('denied')
  })

  it.each(['server_error', 'invalid_request', 'login_required', '', undefined, ['access_denied']])('counts %j as a failed login', (error) => {
    expect(loginErrorReason(error)).toBe('failed')
  })
})

describe('login error references', () => {
  it('makes 8 lowercase hex digits that validLoginErrorRef accepts', () => {
    for (let i = 0; i < 20; i++) {
      const ref = newLoginErrorRef()
      expect(ref).toMatch(/^[0-9a-f]{8}$/)
      expect(validLoginErrorRef(ref)).toBe(ref)
    }
  })

  it.each(['', '0a1b2c3', '0a1b2c3d4', '0A1B2C3D', 'zzzzzzzz', '<b>0a1b</b>', undefined, ['0a1b2c3d']])('rejects %j', (ref) => {
    expect(validLoginErrorRef(ref)).toBeUndefined()
  })
})

describe('renderLoginErrorPage', () => {
  it('escapes the links it is given', () => {
    const html = renderLoginErrorPage({ reason: 'denied', loginUrl: '/auth/login?a="b"&c=<d>', logoutUrl: '/auth/logout' })
    expect(html).toContain('href="/auth/login?a=&quot;b&quot;&amp;c=&lt;d&gt;"')
  })

  it('shows the reference only when given one', () => {
    const page = { reason: 'failed' as const, loginUrl: '/auth/login', logoutUrl: '/auth/logout' }
    expect(renderLoginErrorPage(page)).not.toContain('Reference:')
    expect(renderLoginErrorPage({ ...page, ref: '0a1b2c3d' })).toContain('Reference: 0a1b2c3d')
  })
})
