import { zodResolver } from '@hookform/resolvers/zod'
import { KeyRoundIcon, LockIcon } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { applyServerErrors } from '@/api/errors'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { PasswordInput } from '@/components/ui/password-input'

import { useChangePassword } from './hooks'
import { SettingsCard } from './SettingsCard'
import { ownPasswordSchema } from './schema'

const FIELDS = [
  {
    name: 'current_password',
    label: 'profile.currentPassword',
    hint: 'placeholders.currentPassword',
    autoComplete: 'current-password',
  },
  { name: 'password', label: 'profile.newPassword', hint: 'placeholders.newPassword', autoComplete: 'new-password' },
  {
    name: 'password_confirmation',
    label: 'profile.confirmPassword',
    hint: 'placeholders.confirmPassword',
    autoComplete: 'new-password',
  },
] as const

export function PasswordForm() {
  const { t } = useTranslation()
  const form = useForm({
    resolver: zodResolver(ownPasswordSchema(t)),
    defaultValues: { current_password: '', password: '', password_confirmation: '' },
  })
  const change = useChangePassword((error) => {
    const rest = applyServerErrors(form, error)
    if (rest) toast.error(rest)
  })
  const { errors } = form.formState

  const submit = form.handleSubmit((values) => {
    if (!change.isPending) change.mutate(values, { onSuccess: () => form.reset() })
  })

  return (
    <SettingsCard icon={KeyRoundIcon} title={t('profile.password')} description={t('profile.passwordHint')}>
      <form noValidate onSubmit={submit} className="flex max-w-md flex-col gap-4">
        {FIELDS.map(({ name, label, hint, autoComplete }) => (
          <Field key={name} label={t(label)} error={errors[name]?.message}>
            {(control) => (
              <PasswordInput
                {...control}
                {...form.register(name)}
                icon={LockIcon}
                placeholder={t(hint)}
                autoComplete={autoComplete}
              />
            )}
          </Field>
        ))}
        <Button
          type="submit"
          className="self-start"
          loading={change.isPending}
          aria-disabled={change.isPending || undefined}
        >
          {t('profile.changePassword')}
        </Button>
      </form>
    </SettingsCard>
  )
}
