import { useController, type Control } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Field } from '@/components/ui/field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { Role } from '@/lib/roles'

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
        // Radix reports '' while the chosen option is not there yet; that is not a choice.
        <Select value={field.value} onValueChange={(value) => value && field.onChange(value)}>
          <SelectTrigger {...props} ref={field.ref}>
            <SelectValue placeholder={t('users.chooseRole')} />
          </SelectTrigger>
          <SelectContent>
            {offered.map((role) => (
              <SelectItem key={role.id} value={role.id} disabled={!assignable(role)}>
                {role.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </Field>
  )
}
