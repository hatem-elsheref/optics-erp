import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { applyServerErrors } from '@/api/errors'
import { ApiError } from '@/api/http'
import { FormSection, FormSheet } from '@/components/FormSheet'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

import { useRoleAccess } from './access'
import type { Role } from './api'
import { usePermissionCatalogue, useSaveRole } from './hooks'
import { PermissionChecklist } from './PermissionChecklist'
import { roleSchema } from './schema'

type Props = {
  /** Absent: a new role. */
  role?: Role
  onClose: () => void
  /** Where the focus goes back to. */
  returnFocus: HTMLElement | null
}

/** How many the server says removing `branches.all` would strand; its general sentence is about one person's form. */
function leftWithoutBranch(error: Error): number | undefined {
  if (!(error instanceof ApiError)) return undefined
  const refusal = error.errors.permissions?.find((entry) => entry.code === 'branches_required')
  return refusal?.params.users as number | undefined
}

/** The add, edit and read-only sheet. Mounted only while open, so every opening starts from the role given. */
export function RoleForm({ role, onClose, returnFocus }: Props) {
  const { t } = useTranslation()
  const { lockOf } = useRoleAccess()
  const lock = lockOf(role)
  const form = useForm({
    resolver: zodResolver(roleSchema(t)),
    defaultValues: { name: role?.name ?? '', permissions: role?.permissions ?? [] },
  })
  const save = useSaveRole(role?.id, (error) => {
    const users = leftWithoutBranch(error)
    if (users !== undefined) {
      form.setError('permissions', { type: 'server', message: t('roles.needBranches', { users }) })
      return
    }
    const rest = applyServerErrors(form, error)
    if (rest) toast.error(rest)
  })
  const { errors } = form.formState
  const catalogue = usePermissionCatalogue()
  // Closing mid-save would lose the errors that may come back. A save paused for lack of a connection may wait long.
  const busy = save.isPending && !save.isPaused
  // Without the catalogue the person cannot see what they would be saving.
  const blocked = save.isPending || !catalogue.data

  const submit = form.handleSubmit((values) => {
    if (!lock && !blocked) save.mutate(values, { onSuccess: onClose })
  })

  const note = lock === 'system' ? t('roles.systemNote') : lock === 'beyond' ? t('roles.beyondNote') : undefined

  return (
    <FormSheet
      wide
      title={t(lock ? 'roles.details' : role ? 'roles.edit' : 'roles.add')}
      description={note ?? (lock ? undefined : t('roles.formHint'))}
      busy={busy}
      returnFocus={returnFocus}
      onClose={onClose}
      onSubmit={submit}
      footer={
        !lock && (
          <>
            <Button variant="outline" aria-disabled={busy || undefined} onClick={() => void (busy || onClose())}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" aria-disabled={blocked || undefined}>
              {t('common.save')}
            </Button>
          </>
        )
      }
    >
      <FormSection title={t('roles.identity')}>
        <Field label={t('roles.name')} required={!lock} error={errors.name?.message}>
          {(control) => (
            <Input
              {...control}
              {...form.register('name')}
              placeholder={t('placeholders.roleName')}
              readOnly={lock !== null}
            />
          )}
        </Field>
      </FormSection>
      <Controller
        control={form.control}
        name="permissions"
        render={({ field }) => (
          <PermissionChecklist
            ref={field.ref}
            value={field.value}
            onChange={field.onChange}
            lock={lock}
            error={errors.permissions?.message}
          />
        )}
      />
    </FormSheet>
  )
}
