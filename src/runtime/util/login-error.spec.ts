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

  it('links the app\'s stylesheets, crossorigin as the app\'s shell links them, with no inline styles', () => {
    const html = renderLoginErrorPage({
      reason: 'failed',
      loginUrl: '/auth/login',
      logoutUrl: '/auth/logout',
      stylesheets: ['/_nuxt/entry.abc.css', '/_nuxt/extra.d"e.css'],
    })
    expect(html).toContain('<link rel="stylesheet" href="/_nuxt/entry.abc.css" crossorigin>')
    expect(html).toContain('<link rel="stylesheet" href="/_nuxt/extra.d&quot;e.css" crossorigin>')
    expect(html).not.toContain('<style>')
  })

  it('falls back to inline styles without app stylesheets, as on a dev server', () => {
    const html = renderLoginErrorPage({ reason: 'failed', loginUrl: '/auth/login', logoutUrl: '/auth/logout' })
    expect(html).toContain('<style>')
    expect(html).not.toContain('<link rel="stylesheet"')
  })

  it('uses Bulma\'s markup', () => {
    const html = renderLoginErrorPage({ reason: 'denied', ref: '0a1b2c3d', loginUrl: '/auth/login', logoutUrl: '/auth/logout' })
    expect(html).toContain('<section class="section">')
    expect(html).toContain('<div class="container is-max-tablet">')
    expect(html).toContain('<h1 class="title">Sign-in didn\'t complete</h1>')
    expect(html).toContain('<a class="button is-link" href="/auth/login">Try again</a>')
    expect(html).toContain('<p class="help">Reference: 0a1b2c3d</p>')
  })

  it('shows the reference only when given one', () => {
    const page = { reason: 'failed' as const, loginUrl: '/auth/login', logoutUrl: '/auth/logout' }
    expect(renderLoginErrorPage(page)).not.toContain('Reference:')
    expect(renderLoginErrorPage({ ...page, ref: '0a1b2c3d' })).toContain('Reference: 0a1b2c3d')
  })
})
