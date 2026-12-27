import type { TFunction } from 'i18next'
import { z } from 'zod'

import type { Role } from '@/lib/roles'

import { givesAllBranches } from './access'

/** Backend `PhoneNumber`: an Egyptian mobile, local or with +20; spaces and dashes are ignored. */
const isPhone = (value: string) => /^(?:0|\+?20)1[0125]\d{8}$/.test(value.replace(/[ -]/g, ''))

/**
 * The backend's rules (`ValidatesUserInput`, `SaveUser`), so most mistakes are caught before sending. All in one
 * refinement, so everything wrong is said at once.
 */
export function userSchema(t: TFunction, { creating, roles }: { creating: boolean; roles: Role[] }) {
  return z
    .object({
      name: z.string().trim(),
      phone: z.string().trim(),
      username: z.string().trim(),
      // Not trimmed: the backend keeps a password as typed.
      password: z.string(),
      role_id: z.string(),
      branch_ids: z.array(z.string()),
      permissions_grant: z.array(z.string()),
      permissions_deny: z.array(z.string()),
    })
    .superRefine((values, context) => {
      const refuse = (path: keyof typeof values, message: string) =>
        context.addIssue({ code: 'custom', path: [path], message })
      const atMost = (path: 'name' | 'username' | 'password', max: number) => {
        if (values[path].length > max) refuse(path, t('errors.max', { max }))
      }

      if (!values.name) refuse('name', t('errors.required'))
      atMost('name', 255)

      if (values.phone && !isPhone(values.phone)) refuse('phone', t('errors.phone_invalid'))
      if (!values.phone && !values.username) refuse('phone', t('errors.login_required'))
      if (isPhone(values.username)) refuse('username', t('errors.username_phone_like'))
      atMost('username', 64)

      if (creating && values.password.length < 8) refuse('password', t('errors.min', { min: 8 }))
      atMost('password', 255)

      if (!values.role_id) refuse('role_id', t('errors.required'))
      const role = roles.find(({ id }) => id === values.role_id)
      if (role && values.branch_ids.length === 0) {
        const owner = role.is_system
        const grant = owner ? [] : values.permissions_grant
        const deny = owner ? [] : values.permissions_deny
        if (!givesAllBranches(role, grant, deny)) refuse('branch_ids', t('errors.branches_required'))
      }
    })
}

export type UserValues = z.infer<ReturnType<typeof userSchema>>

/** Backend `ResetUserPasswordRequest`. The confirmation is the screen's own: the server takes the password alone. */
export function passwordSchema(t: TFunction) {
  return z
    .object({
      password: z
        .string()
        .min(8, t('errors.min', { min: 8 }))
        .max(255, t('errors.max', { max: 255 })),
      password_confirmation: z.string(),
    })
    .refine((values) => values.password === values.password_confirmation, {
      path: ['password_confirmation'],
      message: t('errors.confirmed'),
    })
}
