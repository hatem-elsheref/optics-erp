import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { applyServerErrors } from '@/api/errors'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

import { useChangePassword } from './hooks'
import { ownPasswordSchema } from './schema'

const FIELDS = [
  { name: 'current_password', label: 'profile.currentPassword', autoComplete: 'current-password' },
  { name: 'password', label: 'profile.newPassword', autoComplete: 'new-password' },
  { name: 'password_confirmation', label: 'profile.confirmPassword', autoComplete: 'new-password' },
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
    <section aria-labelledby="password-heading" className="flex flex-col gap-3">
      <h2 id="password-heading" className="text-lg font-semibold">
        {t('profile.changePassword')}
      </h2>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        {FIELDS.map(({ name, label, autoComplete }) => (
          <Field key={name} label={t(label)} error={errors[name]?.message}>
            {(control) => (
              <Input {...control} {...form.register(name)} type="password" dir="ltr" autoComplete={autoComplete} />
            )}
          </Field>
        ))}
        <Button type="submit" className="self-start" aria-disabled={change.isPending || undefined}>
          {t('profile.changePassword')}
        </Button>
      </form>
    </section>
  )
}
