import { useController, type Control } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { useAuth } from '@/lib/session'

import { CheckboxGroup } from './CheckboxGroup'
import type { UserValues } from './schema'

type Props = { control: Control<UserValues>; name: 'permissions_grant' | 'permissions_deny' }

/** Permissions added to, or taken from, the role's. Only what the actor holds is offered. */
export function UserOverridesField({ control, name }: Props) {
  const { t, i18n } = useTranslation()
  const { me } = useAuth()
  const { field, fieldState } = useController({ control, name })

  const nameOf = (permission: string) => t(`permissions.${permission}` as never, { defaultValue: permission })
  // Set by someone who holds more: saved as it was, and named so it is not a surprise.
  const kept = field.value.filter((permission) => !me.permissions.includes(permission))

  return (
    <CheckboxGroup
      ref={field.ref}
      legend={t(name === 'permissions_grant' ? 'users.grant' : 'users.deny')}
      options={me.permissions.map((permission) => ({ value: permission, label: nameOf(permission) }))}
      hint={
        kept.length > 0
          ? t('users.keptOverrides', { list: new Intl.ListFormat(i18n.language).format(kept.map(nameOf)) })
          : undefined
      }
      value={field.value}
      onChange={field.onChange}
      error={fieldState.error?.message}
    />
  )
}
