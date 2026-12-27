import type { TFunction } from 'i18next'
import { z } from 'zod'

import { apiJson } from '@/api/http'

/** The backend's rule for any new password. Not trimmed: it is kept as typed. */
export const newPassword = (t: TFunction) =>
  z
    .string()
    .min(8, t('errors.min', { min: 8 }))
    .max(255, t('errors.max', { max: 255 }))

export const PASSWORD_MIN = 8

/** Backend `ChangeOwnPasswordRequest` (`PUT /api/auth/password`, 204). Signs out every other device. */
export type PasswordChange = { current_password: string; password: string; password_confirmation: string }

export const changeOwnPassword = (body: PasswordChange) => apiJson<void>('/api/auth/password', { method: 'PUT', body })

/**
 * The backend's `password_like_login`: the password is the person's mobile in any form (`010…`, `+2010…`, `2010…`,
 * with spaces or dashes) or their username, ignoring case.
 */
export function looksLikeLogin(password: string, who: { phone?: string | null; username?: string | null }): boolean {
  const typed = password.trim().toLowerCase()
  if (!typed) return false
  if (who.username && typed === who.username.toLowerCase()) return true
  if (!who.phone) return false
  const digits = typed.replace(/[\s\-+()]/g, '')
  if (!/^\d+$/.test(digits)) return false
  const e164 = who.phone.replace(/\D/g, '') // 201012345678
  const national = e164.startsWith('20') ? `0${e164.slice(2)}` : e164
  return digits === e164 || digits === national || digits === `00${e164}`
}

export type RuleId = 'min' | 'notLogin' | 'different' | 'match'
export type Rule = { id: RuleId; ok: boolean }

/** The live checklist under a new password: what the server will check, said before it is sent. */
export function passwordRules(values: {
  password: string
  confirmation: string
  current?: string
  phone?: string | null
  username?: string | null
}): Rule[] {
  const { password, confirmation, current } = values
  const rules: Rule[] = [
    { id: 'min', ok: password.length >= PASSWORD_MIN },
    { id: 'notLogin', ok: password.length > 0 && !looksLikeLogin(password, values) },
  ]
  if (current !== undefined) rules.push({ id: 'different', ok: password.length > 0 && password !== current })
  rules.push({ id: 'match', ok: password.length > 0 && password === confirmation })
  return rules
}

export type Strength = 0 | 1 | 2 | 3 | 4

/** A rough strength, for the meter only (the rules above are what is enforced): 0 empty … 4 strong. */
export function passwordStrength(password: string): Strength {
  if (!password) return 0
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length
  let score = 0
  if (password.length >= PASSWORD_MIN) score++
  if (password.length >= 12) score++
  if (kinds >= 2) score++
  if (kinds >= 3) score++
  if (password.length < PASSWORD_MIN) score = Math.min(score, 1)
  return Math.max(1, Math.min(4, score)) as Strength
}

/** No 0/O, 1/l/I: a temporary password is read out over the counter or typed from a message. */
const LOWER = 'abcdefghjkmnpqrstuvwxyz'
const UPPER = 'ABCDEFGHJKMNPQRSTUVWXYZ'
const DIGITS = '23456789'
const ALL = LOWER + UPPER + DIGITS

function randomIndex(size: number): number {
  const buffer = new Uint32Array(1)
  // Rejection sampling keeps every character equally likely.
  const limit = Math.floor(0x1_0000_0000 / size) * size
  do crypto.getRandomValues(buffer)
  while (buffer[0]! >= limit)
  return buffer[0]! % size
}

/** A strong temporary password in three groups of four (`Kx7m-Pq4r-Tz9w`): letters of both cases and digits. */
export function temporaryPassword(): string {
  for (;;) {
    const chars = Array.from({ length: 12 }, () => ALL[randomIndex(ALL.length)]!)
    const value = chars.join('')
    if ([LOWER, UPPER, DIGITS].every((set) => [...value].some((char) => set.includes(char)))) {
      return [value.slice(0, 4), value.slice(4, 8), value.slice(8)].join('-')
    }
  }
}
