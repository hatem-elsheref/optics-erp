import { describe, expect, it } from 'vitest'

import { clockOf } from './countdown'
import { looksLikeLogin, passwordRules, passwordStrength, temporaryPassword } from './password'

const who = { phone: '+201012345678', username: 'Hany.M' }

describe('looksLikeLogin (the backend’s password_like_login)', () => {
  it.each(['01012345678', '+201012345678', '201012345678', '0101 234 5678', '010-1234-5678', '00201012345678'])(
    'catches the mobile as %s',
    (value) => expect(looksLikeLogin(value, who)).toBe(true),
  )

  it('catches the username whatever the case', () => {
    expect(looksLikeLogin('hany.m', who)).toBe(true)
    expect(looksLikeLogin('HANY.M', who)).toBe(true)
  })

  it('lets anything else through', () => {
    for (const value of ['01012345679', 'hany.m2', 'Kx7m-Pq4r-Tz9w', '']) expect(looksLikeLogin(value, who)).toBe(false)
    expect(looksLikeLogin('01012345678', { phone: null, username: null })).toBe(false)
  })
})

describe('passwordRules', () => {
  const ok = (rules: ReturnType<typeof passwordRules>) => Object.fromEntries(rules.map((r) => [r.id, r.ok]))

  it('asks "different" only when there is a current password', () => {
    expect(ok(passwordRules({ password: 'a', confirmation: 'a' }))).not.toHaveProperty('different')
    expect(ok(passwordRules({ password: 'abcdefgh', confirmation: 'abcdefgh', current: 'abcdefgh', ...who }))).toEqual({
      min: true,
      notLogin: true,
      different: false,
      match: true,
    })
  })

  it('is all unmet while empty', () => {
    expect(Object.values(ok(passwordRules({ password: '', confirmation: '', current: '' })))).toEqual([
      false,
      false,
      false,
      false,
    ])
  })
})

describe('passwordStrength', () => {
  it('grows with length and variety', () => {
    expect(passwordStrength('')).toBe(0)
    expect(passwordStrength('abc')).toBe(1)
    expect(passwordStrength('abcdefgh')).toBe(1)
    expect(passwordStrength('abcdefg1')).toBe(2)
    expect(passwordStrength('abcdefG1')).toBe(3)
    expect(passwordStrength('abcdefG1-xyz')).toBe(4)
  })
})

describe('temporaryPassword', () => {
  it('is three groups of four, with both cases and digits, and no look-alike characters', () => {
    for (let i = 0; i < 50; i++) {
      const value = temporaryPassword()
      expect(value).toMatch(/^[A-Za-z2-9]{4}-[A-Za-z2-9]{4}-[A-Za-z2-9]{4}$/)
      expect(value).toMatch(/[a-z]/)
      expect(value).toMatch(/[A-Z]/)
      expect(value).toMatch(/\d/)
      expect(value).not.toMatch(/[01OIlo]/)
    }
    expect(temporaryPassword()).not.toBe(temporaryPassword())
  })
})

describe('clockOf', () => {
  it('says minutes and seconds', () => {
    expect(clockOf(45)).toBe('0:45')
    expect(clockOf(75)).toBe('1:15')
    expect(clockOf(5)).toBe('0:05')
  })
})
