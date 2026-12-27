import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { applyServerErrors } from '@/api/errors'
import { ApiError } from '@/api/http'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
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

/** The add, edit and read-only dialog. Mounted only while open, so every opening starts from the role given. */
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

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          returnFocus?.focus()
        }}
      >
        <DialogHeader>
          <DialogTitle>{t(lock ? 'roles.details' : role ? 'roles.edit' : 'roles.add')}</DialogTitle>
          {(lock === 'system' || lock === 'beyond') && (
            <DialogDescription>{t(lock === 'system' ? 'roles.systemNote' : 'roles.beyondNote')}</DialogDescription>
          )}
        </DialogHeader>
        <form noValidate onSubmit={submit} className="flex flex-col gap-4">
          <Field label={t('roles.name')} error={errors.name?.message}>
            {(control) => <Input {...control} {...form.register('name')} readOnly={lock !== null} />}
          </Field>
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
          {!lock && (
            <DialogFooter>
              <Button variant="outline" aria-disabled={busy || undefined} onClick={() => void (busy || onClose())}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" aria-disabled={blocked || undefined}>
                {t('common.save')}
              </Button>
            </DialogFooter>
          )}
        </form>
      </DialogContent>
    </Dialog>
  )
}
