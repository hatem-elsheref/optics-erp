import { useController, useWatch, type Control } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Field } from '@/components/ui/field'
import { MultiCombobox } from '@/components/ui/multi-combobox'
import type { Role } from '@/lib/roles'

import { givesAllBranches } from './access'
import type { BranchOption } from './hooks'
import type { UserValues } from './schema'

type Props = { control: Control<UserValues>; branches: BranchOption[]; role: Role | undefined }

/** The branches a person works in, as chips; what is chosen but no longer offered stays chosen. */
export function UserBranchesField({ control, branches, role }: Props) {
  const { t } = useTranslation()
  const { field, fieldState } = useController({ control, name: 'branch_ids' })
  const [grant, deny] = useWatch({ control, name: ['permissions_grant', 'permissions_deny'] })
  const everywhere = role && givesAllBranches(role, role.is_system ? [] : grant, role.is_system ? [] : deny)

  return (
    <Field
      label={t('users.branches')}
      hint={everywhere ? t('users.allBranches') : undefined}
      error={fieldState.error?.message}
    >
      {(props) => (
        <MultiCombobox
          {...props}
          ref={field.ref}
          value={field.value}
          onChange={field.onChange}
          placeholder={t('placeholders.branches')}
          options={branches.map((branch) => ({
            value: branch.id,
            label: branch.name,
            hint: branch.is_active === false ? `${branch.code} · ${t('users.inactiveBranch')}` : branch.code,
          }))}
        />
      )}
    </Field>
  )
}
