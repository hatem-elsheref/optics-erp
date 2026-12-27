import { useController, useWatch, type Control } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import type { Role } from '@/lib/roles'

import { givesAllBranches } from './access'
import { CheckboxGroup } from './CheckboxGroup'
import type { BranchOption } from './hooks'
import type { UserValues } from './schema'

type Props = { control: Control<UserValues>; branches: BranchOption[]; role: Role | undefined }

export function UserBranchesField({ control, branches, role }: Props) {
  const { t } = useTranslation()
  const { field, fieldState } = useController({ control, name: 'branch_ids' })
  const [grant, deny] = useWatch({ control, name: ['permissions_grant', 'permissions_deny'] })
  const everywhere = role && givesAllBranches(role, role.is_system ? [] : grant, role.is_system ? [] : deny)

  return (
    <CheckboxGroup
      ref={field.ref}
      legend={t('users.branches')}
      options={branches.map((branch) => ({
        value: branch.id,
        label: branch.is_active === false ? `${branch.name} (${t('users.inactiveBranch')})` : branch.name,
      }))}
      value={field.value}
      onChange={field.onChange}
      hint={everywhere ? t('users.allBranches') : undefined}
      error={fieldState.error?.message}
    />
  )
}
