import { zodResolver } from '@hookform/resolvers/zod'
import { LockIcon, UserIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate } from 'react-router'
import { z } from 'zod'

import { applyServerErrors } from '@/api/errors'
import { ApiError } from '@/api/http'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { Switch } from '@/components/ui/switch'
import { useCountdown } from '@/lib/countdown'
import { useDocumentTitle } from '@/lib/documentTitle'

import { AuthHeading, AuthLayout, ShopChip } from './AuthLayout'
import { useLogin } from './hooks'
import { CHANGE_PASSWORD_PATH, localPath } from './localPath'
import { LoginNotice, type Notice } from './LoginNotice'
import { useShake } from './useShake'

/**
 * Sign-in. Wrong credentials go under the login field; a refused account, a wait after too many attempts (counted
 * down, the button held meanwhile) or a failure with no field go in a notice above the form. The form shakes softly
 * on a refusal. Enter submits; the first field has the focus.
 */
export function LoginPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('auth.title'))
  const navigate = useNavigate()
  const from = localPath((useLocation().state as { from?: string } | null)?.from)
  const login = useLogin()
  const wait = useCountdown()
  const [notice, setNotice] = useState<Notice | null>(null)
  const [formRef, shake] = useShake<HTMLFormElement>()
  const required = t('errors.required')
  const schema = z.object({
    login: z.string().trim().min(1, required),
    password: z.string().min(1, required),
    remember: z.boolean(),
  })
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { login: '', password: '', remember: false } })
  const rememberId = useId()
  const { setFocus } = form
  // "Forgot password?" starts with what was typed here.
  const typed = useWatch({ control: form.control, name: 'login' })
  const held = login.isPending || wait.left > 0

  useEffect(() => setFocus('login'), [setFocus])

  const refused = (error: Error) => {
    shake()
    const code = error instanceof ApiError ? error.errors.login?.[0] : undefined
    if (code?.code === 'too_many_attempts' && error instanceof ApiError) {
      const seconds = Number(code.params.seconds ?? error.retryAfter ?? 60)
      wait.start(Number.isFinite(seconds) && seconds > 0 ? seconds : 60)
      return setNotice({ kind: 'throttled' })
    }
    if (code?.code === 'account_inactive') return setNotice({ kind: 'inactive' })
    const rest = applyServerErrors(form, error)
    if (rest) setNotice({ kind: 'other', text: rest })
  }

  const submit = form.handleSubmit(
    (values) => {
      if (held) return
      setNotice(null)
      login.mutate(values, {
        onSuccess: (me) =>
          void navigate(me.must_change_password ? CHANGE_PASSWORD_PATH : from, {
            replace: true,
            state: me.must_change_password ? { from } : null,
          }),
        onError: refused,
      })
    },
    () => shake(),
  )

  return (
    <AuthLayout>
      <ShopChip />
      <AuthHeading title={t('auth.welcome')} lead={t('auth.subtitle')} />

      <form ref={formRef} noValidate onSubmit={submit} aria-busy={login.isPending} className="mt-8 flex flex-col gap-5">
        {notice && <LoginNotice notice={notice} secondsLeft={wait.left} />}
        <Field label={t('auth.login')} error={form.formState.errors.login?.message}>
          {(control) => (
            <Input
              {...control}
              {...form.register('login')}
              dir="ltr"
              icon={UserIcon}
              placeholder={t('placeholders.login')}
              className="login-field"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="next"
            />
          )}
        </Field>
        <Field label={t('auth.password')} error={form.formState.errors.password?.message}>
          {(control) => (
            <PasswordInput
              {...control}
              {...form.register('password')}
              icon={LockIcon}
              placeholder={t('placeholders.password')}
              className="login-field"
              autoComplete="current-password"
              enterKeyHint="go"
            />
          )}
        </Field>
        <div className="flex items-center justify-between gap-3">
          <Controller
            control={form.control}
            name="remember"
            render={({ field }) => (
              <label htmlFor={rememberId} className="flex cursor-pointer items-center gap-3 select-none">
                <Switch
                  id={rememberId}
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  onBlur={field.onBlur}
                  ref={field.ref}
                />
                <span className="text-sm font-medium">{t('auth.remember')}</span>
              </label>
            )}
          />
          <Link
            to="/forgot-password"
            state={{ login: typed.trim() }}
            className="-mx-1 rounded px-1 text-sm font-medium text-primary transition-colors hover:bg-primary/10"
          >
            {t('auth.forgot')}
          </Link>
        </div>
        <Button
          type="submit"
          size="lg"
          className="mt-1 h-11 w-full disabled:opacity-80"
          disabled={held}
          loading={login.isPending}
        >
          {t('auth.signIn')}
        </Button>
      </form>
      <p className="mt-8 border-t pt-5 text-center text-xs leading-relaxed text-muted-foreground">
        {t('auth.noAccount')}
      </p>
    </AuthLayout>
  )
}
