import { zodResolver } from '@hookform/resolvers/zod'
import { CircleAlertIcon, KeyRoundIcon, LockIcon, LogOutIcon, ShieldCheckIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'

import { applyServerErrors } from '@/api/errors'
import { PasswordChecklist, StrengthMeter } from '@/components/PasswordChecklist'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { PasswordInput } from '@/components/ui/password-input'
import { useDocumentTitle } from '@/lib/documentTitle'
import { looksLikeLogin, newPassword, passwordRules } from '@/lib/password'
import { useAuth } from '@/lib/session'
import { useLogout } from '@/lib/useSignOut'

import { AuthAlert, AuthHeading, AuthLayout } from './AuthLayout'
import { useChooseOwnPassword } from './hooks'
import { useShake } from './useShake'

/**
 * Choosing one's own password, at the door: the account still has a temporary one (a manager set it, or it is new).
 * Nothing else opens until this is done, except signing out. A strength meter and the live rules sit under the new
 * password; success goes on to where the person was headed.
 */
export function ChangePasswordPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('choose.title'))
  const { me } = useAuth()
  const choose = useChooseOwnPassword()
  const logout = useLogout()
  const [problem, setProblem] = useState<string | null>(null)
  const [formRef, shake] = useShake<HTMLFormElement>()
  const rulesId = useId()

  const schema = z
    .object({
      current_password: z.string().min(1, t('errors.required')),
      password: newPassword(t).refine((value) => !looksLikeLogin(value, me), t('errors.password_like_login')),
      password_confirmation: z.string(),
    })
    .refine((v) => v.password !== v.current_password, { path: ['password'], message: t('errors.different') })
    .refine((v) => v.password === v.password_confirmation, {
      path: ['password_confirmation'],
      message: t('errors.confirmed'),
    })
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { current_password: '', password: '', password_confirmation: '' },
  })
  const [current, password, confirmation] = useWatch({
    control: form.control,
    name: ['current_password', 'password', 'password_confirmation'],
  })
  const { errors } = form.formState
  const { setFocus } = form

  useEffect(() => setFocus('current_password'), [setFocus])

  const submit = form.handleSubmit((values) => {
    if (choose.isPending) return
    setProblem(null)
    choose.mutate(values, {
      onSuccess: () => {
        // The guard (RequireAuth) sees the cleared flag and goes on to where the person was headed.
        toast.success(t('choose.done'))
      },
      onError: (error) => {
        shake()
        const rest = applyServerErrors(form, error)
        if (rest) setProblem(rest)
      },
    })
  }, shake)

  const signOut = (
    <Button
      variant="ghost"
      onClick={() => logout.isPending || logout.mutate()}
      aria-disabled={logout.isPending || undefined}
    >
      <LogOutIcon aria-hidden className="rtl:rotate-180" />
      {t('auth.signOut')}
    </Button>
  )

  return (
    <AuthLayout corner={signOut}>
      <AuthHeading
        icon={
          <span className="mb-5 grid size-12 place-items-center rounded-2xl bg-primary/12 text-primary">
            <ShieldCheckIcon aria-hidden className="size-5.5" strokeWidth={1.9} />
          </span>
        }
        title={t('choose.title')}
        lead={t('choose.lead', { name: me.name })}
      />

      <form
        ref={formRef}
        noValidate
        onSubmit={submit}
        aria-busy={choose.isPending}
        className="mt-7 flex flex-col gap-5"
      >
        {problem && <AuthAlert icon={CircleAlertIcon}>{problem}</AuthAlert>}
        <Field label={t('choose.current')} hint={t('choose.currentHint')} error={errors.current_password?.message}>
          {(control) => (
            <PasswordInput
              {...control}
              {...form.register('current_password')}
              icon={KeyRoundIcon}
              placeholder={t('placeholders.temporaryPassword')}
              autoComplete="current-password"
            />
          )}
        </Field>
        <Field label={t('profile.newPassword')} error={errors.password?.message}>
          {(control) => (
            <div className="flex flex-col gap-2.5">
              <PasswordInput
                {...control}
                aria-describedby={[control['aria-describedby'], rulesId].filter(Boolean).join(' ')}
                {...form.register('password')}
                icon={LockIcon}
                placeholder={t('placeholders.newPassword')}
                autoComplete="new-password"
              />
              <StrengthMeter password={password} />
            </div>
          )}
        </Field>
        <Field label={t('profile.confirmPassword')} error={errors.password_confirmation?.message}>
          {(control) => (
            <PasswordInput
              {...control}
              {...form.register('password_confirmation')}
              icon={LockIcon}
              placeholder={t('placeholders.confirmPassword')}
              autoComplete="new-password"
            />
          )}
        </Field>
        <div className="rounded-xl border bg-card px-3.5 py-3">
          <PasswordChecklist
            id={rulesId}
            rules={passwordRules({ password, confirmation, current, phone: me.phone, username: me.username })}
          />
        </div>
        <Button
          type="submit"
          size="lg"
          className="h-11 w-full"
          loading={choose.isPending}
          aria-disabled={choose.isPending || undefined}
        >
          {t('choose.submit')}
        </Button>
      </form>
      <p className="mt-6 text-center text-xs leading-relaxed text-muted-foreground">{t('choose.devices')}</p>
    </AuthLayout>
  )
}
