import { describe, it, expect } from 'vitest'
import { authErrorMessage } from './authService'

describe('authErrorMessage', () => {
  it('maps known codes', () => {
    expect(authErrorMessage({ code: 'auth/email-already-in-use' })).toMatch(/already exists/)
  })
  it('does not reveal whether the email exists on login', () => {
    expect(authErrorMessage({ code: 'auth/user-not-found' })).toBe(authErrorMessage({ code: 'auth/wrong-password' }))
  })
  it('falls back for unknown errors', () => {
    expect(authErrorMessage(new Error('boom'))).toMatch(/Something went wrong/)
  })
})
