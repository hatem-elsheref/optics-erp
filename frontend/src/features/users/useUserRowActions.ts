import { KeyRoundIcon, PencilIcon, PowerIcon, PowerOffIcon, UserRoundIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { RowAction } from '@/components/data/RowActions'
import { screens } from '@/components/layout/screens'
import { useAllRoles } from '@/lib/roles'

import { useUserAccess } from './access'
import type { User } from './api'
import type { UserAction } from './useUserDialogs'

/** What may be done to a person, by the backend's rules: nothing to someone beyond reach, no switching off oneself. */
export function useUserRowActions(act: (action: UserAction, user: User, opener: HTMLElement) => void, busy: boolean) {
  const { t } = useTranslation()
  const { isSelf, outOfReach } = useUserAccess()
  const roles = useAllRoles().data ?? []

  const beyond = (user: User) => outOfReach(user, roles)

  const actionsFor = (user: User): RowAction[] => {
    if (beyond(user)) return []
    const edit: RowAction = {
      label: t('common.edit'),
      icon: PencilIcon,
      onSelect: (opener) => act('edit', user, opener),
    }
    // One's own password is changed from the profile, with the current one.
    if (isSelf(user))
      return [edit, { label: t('users.profile'), icon: UserRoundIcon, to: screens.profile.path, separated: true }]
    return [
      edit,
      { label: t('users.resetPassword'), icon: KeyRoundIcon, onSelect: (opener) => act('reset', user, opener) },
      {
        label: t(user.is_active ? 'users.deactivate' : 'users.activate'),
        icon: user.is_active ? PowerOffIcon : PowerIcon,
        destructive: user.is_active,
        busy,
        separated: true,
        onSelect: (opener) => act('toggle', user, opener),
      },
    ]
  }

  return { actionsFor, beyond, isSelf }
}
