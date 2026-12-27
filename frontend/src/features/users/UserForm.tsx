import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { applyServerErrors, errorMessage } from '@/api/errors'
import { FormSection, FormSheet } from '@/components/FormSheet'
import { Button } from '@/components/ui/button'
import { RowsSkeleton } from '@/components/ui/skeleton'

import type { User } from './api'
import { useFormOptions, useSaveUser } from './hooks'
import { userSchema } from './schema'
import { UserBranchesField } from './UserBranchesField'
import { UserIdentityFields } from './UserIdentityFields'
import { UserOverridesField } from './UserOverridesField'
import { UserRoleField } from './UserRoleField'

type Props = {
  /** Absent: a new user. */
  user?: User
  onClose: () => void
  /** Where the focus goes back to. */
  returnFocus: HTMLElement | null
}

/** The add and edit sheet, in three sections: identity, access, permission overrides. Mounted only while open, so every opening starts from the user given. */
export function UserForm({ user, onClose, returnFocus }: Props) {
  const { t } = useTranslation()
  const options = useFormOptions(user?.branches ?? [])
  const form = useForm({
    resolver: zodResolver(userSchema(t, { creating: !user, roles: options.roles })),
    defaultValues: {
      name: user?.name ?? '',
      phone: user?.phone ?? '',
      username: user?.username ?? '',
      password: '',
      role_id: user?.role.id ?? '',
      branch_ids: user?.branches.map((branch) => branch.id) ?? [],
      permissions_grant: user?.permissions_grant ?? [],
      permissions_deny: user?.permissions_deny ?? [],
    },
  })
  const save = useSaveUser(user?.id, (error) => {
    const rest = applyServerErrors(form, error)
    if (rest) toast.error(rest)
  })
  const roleId = useWatch({ control: form.control, name: 'role_id' })
  const role = options.roles.find(({ id }) => id === roleId)
  // Closing mid-save would lose the errors that may come back. A save paused for lack of a connection may wait long.
  const busy = save.isPending && !save.isPaused
  const blocked = save.isPending || !options.ready

  const submit = form.handleSubmit(({ password, phone, username, ...values }) => {
    if (blocked) return
    // The owner role takes no overrides.
    const overrides = role?.is_system ? { permissions_grant: [], permissions_deny: [] } : {}
    save.mutate(
      { ...values, ...overrides, phone: phone || null, username: username || null, ...(!user && { password }) },
      { onSuccess: onClose },
    )
  })

  return (
    <FormSheet
      wide
      title={t(user ? 'users.edit' : 'users.add')}
      description={user ? user.name : t('users.addHint')}
      busy={busy}
      returnFocus={returnFocus}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <Button variant="outline" aria-disabled={busy || undefined} onClick={() => void (busy || onClose())}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" aria-disabled={blocked || undefined}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <FormSection title={t('users.identity')}>
        <UserIdentityFields form={form} creating={!user} />
      </FormSection>
      <FormSection title={t('users.access')} description={t('users.accessHint')}>
        {options.loading && <RowsSkeleton rows={2} rowClass="h-10" />}
        {options.error && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/8 p-3">
            <p role="alert" className="flex-1 text-sm font-semibold text-destructive">
              {errorMessage(options.error)}
            </p>
            <Button variant="outline" size="sm" onClick={options.retry}>
              {t('common.retry')}
            </Button>
          </div>
        )}
        {options.ready && (
          <>
            <UserRoleField control={form.control} roles={options.roles} current={user?.role.id} />
            <UserBranchesField control={form.control} branches={options.branches} role={role} />
          </>
        )}
      </FormSection>
      {options.ready && !role?.is_system && (
        <FormSection title={t('users.overrides')} description={t('users.overridesHint')}>
          <UserOverridesField control={form.control} name="permissions_grant" />
          <UserOverridesField control={form.control} name="permissions_deny" />
        </FormSection>
      )}
    </FormSheet>
  )
}
