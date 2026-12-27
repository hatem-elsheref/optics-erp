import { LockIcon } from 'lucide-react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { applyServerErrors } from '@/api/errors'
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
import { PasswordInput } from '@/components/ui/password-input'

import type { User } from './api'
import { useResetPassword } from './hooks'
import { passwordSchema } from './schema'

type Props = {
  user: User
  onClose: () => void
  /** Where the focus goes back to. */
  returnFocus: HTMLElement
}

export function ResetPasswordDialog({ user, onClose, returnFocus }: Props) {
  const { t } = useTranslation()
  const form = useForm({
    resolver: zodResolver(passwordSchema(t)),
    defaultValues: { password: '', password_confirmation: '' },
  })
  const reset = useResetPassword(user.id, (error) => {
    const rest = applyServerErrors(form, error)
    if (rest) toast.error(rest)
  })
  const { errors } = form.formState
  const busy = reset.isPending && !reset.isPaused

  const submit = form.handleSubmit(({ password }) => {
    if (!reset.isPending) reset.mutate(password, { onSuccess: onClose })
  })

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          returnFocus.focus()
        }}
      >
        <DialogHeader>
          <DialogTitle>{t('users.resetTitle', { name: user.name })}</DialogTitle>
          <DialogDescription>{t('users.resetBody')}</DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={submit} className="flex flex-col gap-4">
          {(['password', 'password_confirmation'] as const).map((name) => (
            <Field
              key={name}
              label={t(name === 'password' ? 'users.newPassword' : 'users.confirmPassword')}
              error={errors[name]?.message}
            >
              {(control) => (
                <PasswordInput
                  {...control}
                  {...form.register(name)}
                  icon={LockIcon}
                  placeholder={t(name === 'password' ? 'placeholders.newPassword' : 'placeholders.confirmPassword')}
                  autoComplete="new-password"
                />
              )}
            </Field>
          ))}
          <DialogFooter>
            <Button variant="outline" aria-disabled={busy || undefined} onClick={() => void (busy || onClose())}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" aria-disabled={reset.isPending || undefined}>
              {t('common.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
