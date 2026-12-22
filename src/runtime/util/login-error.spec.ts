import { describe, it, expect } from 'vitest'
import { newLoginErrorRef, renderLoginErrorPage } from './login-error'

describe('newLoginErrorRef', () => {
  it('makes 8 lowercase hex digits, different each time', () => {
    const refs = new Set(Array.from({ length: 20 }, () => newLoginErrorRef()))
    for (const ref of refs) {
      expect(ref).toMatch(/^[0-9a-f]{8}$/)
    }
    expect(refs.size).toBe(20)
  })
})

describe('renderLoginErrorPage', () => {
  const page = { ref: '0a1b2c3d', loginUrl: '/auth/login', logoutUrl: '/auth/logout' }

  it('shows fixed text, both links and the reference', () => {
    const html = renderLoginErrorPage(page)
    expect(html).toContain('<h1>Sign-in didn\'t complete</h1>')
    expect(html).toContain('<p>Sign-in was cancelled or couldn\'t be completed.</p>')
    expect(html).toContain('<a class="button" href="/auth/login">Try again</a>')
    expect(html).toContain('<a href="/auth/logout">Sign in with another account</a>')
    expect(html).toContain('Reference: 0a1b2c3d')
  })

  it('escapes the links and the reference', () => {
    const html = renderLoginErrorPage({ ref: '<b>', loginUrl: '/auth/login?a="b"&c=<d>', logoutUrl: '/auth/logout' })
    expect(html).toContain('href="/auth/login?a=&quot;b&quot;&amp;c=&lt;d&gt;"')
    expect(html).toContain('Reference: &lt;b&gt;')
  })
})
