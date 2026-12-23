import { describe, it, expect } from 'vitest'
import { newLoginErrorRef, validLoginErrorRef } from './login-error'

describe('login error references', () => {
  it('makes 8 lowercase hex digits, different each time, that validLoginErrorRef accepts', () => {
    const refs = new Set(Array.from({ length: 20 }, () => newLoginErrorRef()))
    expect(refs.size).toBe(20)
    for (const ref of refs) {
      expect(ref).toMatch(/^[0-9a-f]{8}$/)
      expect(validLoginErrorRef(ref)).toBe(ref)
    }
  })

  it.each(['', '0a1b2c3', '0a1b2c3d4', '0A1B2C3D', 'zzzzzzzz', '<b>0a1b</b>', 'Call 555', undefined, ['0a1b2c3d']])('rejects %j', (ref) => {
    expect(validLoginErrorRef(ref)).toBeUndefined()
  })
})
