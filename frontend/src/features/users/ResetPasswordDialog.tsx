import { LockIcon, WandSparklesIcon } from 'lucide-react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { applyServerErrors } from '@/api/errors'
import { CopyButton } from '@/components/CopyButton'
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
import { temporaryPassword } from '@/lib/password'

import type { User } from './api'
import { useResetPassword } from './hooks'
import { passwordSchema } from './schema'

type Props = {
  user: Pick<User, 'id' | 'name'>
  onClose: () => void
  /** Where the focus goes back to. */
  returnFocus: HTMLElement
}

/**
 * A temporary password for someone (they choose their own at the next sign-in). "Generate" fills a strong one in
 * both fields and shows it with a copy button, to hand over at the counter.
 */
export function ResetPasswordDialog({ user, onClose, returnFocus }: Props) {
  const { t } = useTranslation()
  const [generated, setGenerated] = useState<string | null>(null)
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

  // Typing over a generated password means it is no longer the one shown.
  const typedOver = () => setGenerated(null)

  const generate = () => {
    const value = temporaryPassword()
    setGenerated(value)
    for (const name of ['password', 'password_confirmation'] as const) {
      form.setValue(name, value, { shouldDirty: true, shouldValidate: form.formState.isSubmitted })
    }
  }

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
          <DialogDescription>{t('users.temporaryBody')}</DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={submit} className="flex flex-col gap-4">
          <Button type="button" variant="outline" className="self-start" onClick={generate}>
            <WandSparklesIcon aria-hidden />
            {t('password.generate')}
          </Button>
          {generated && (
            <div className="flex items-center gap-3 rounded-xl border border-primary/25 bg-primary/6 px-3.5 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-muted-foreground">{t('password.generated')}</p>
                <p dir="ltr" className="mt-0.5 truncate font-mono text-base font-bold tracking-wide select-all">
                  {generated}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{t('password.generatedHint')}</p>
              </div>
              <CopyButton value={generated} label={t('password.copyWhat')} className="size-9" />
            </div>
          )}
          {(['password', 'password_confirmation'] as const).map((name) => (
            <Field
              key={name}
              label={t(name === 'password' ? 'users.newPassword' : 'users.confirmPassword')}
              error={errors[name]?.message}
            >
              {(control) => (
                <PasswordInput
                  {...control}
                  {...form.register(name, { onChange: typedOver })}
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
            <Button type="submit" loading={reset.isPending} aria-disabled={reset.isPending || undefined}>
              {t('common.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
