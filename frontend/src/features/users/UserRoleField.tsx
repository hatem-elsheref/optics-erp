import { useController, type Control } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Field } from '@/components/ui/field'
import { Select } from '@/components/ui/select'
import { type Role, roleLabel } from '@/lib/roles'

import { useUserAccess } from './access'
import type { UserValues } from './schema'

type Props = {
  control: Control<UserValues>
  roles: Role[]
  /** The role the person has now: shown even when the actor cannot assign it. */
  current?: string
}

export function UserRoleField({ control, roles, current }: Props) {
  const { t } = useTranslation()
  const { assignable } = useUserAccess()
  const { field, fieldState } = useController({ control, name: 'role_id' })
  const offered = roles.filter((role) => assignable(role) || role.id === current)

  return (
    <Field label={t('users.role')} error={fieldState.error?.message}>
      {(props) => (
        <Select
          {...props}
          ref={field.ref}
          value={field.value}
          onChange={field.onChange}
          placeholder={t('users.chooseRole')}
          options={offered.map((role) => ({
            value: role.id,
            label: roleLabel(role, t),
            hint: role.permissions.includes('*')
              ? t('roles.allPermissions')
              : t('roles.permissionCount', { count: role.permissions.length }),
            disabled: !assignable(role),
          }))}
        />
      )}
    </Field>
  )
}
