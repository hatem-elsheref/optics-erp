import { zodResolver } from '@hookform/resolvers/zod'
import { LanguagesIcon } from 'lucide-react'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'

import { applyServerErrors } from '@/api/errors'
import { BrandMark } from '@/components/layout/BrandMark'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'

import { useLogin } from './hooks'

/** Only a path of this app: `//host` and `/\\host` leave it. */
const localPath = (from: string | undefined) => (from && /^\/(?![/\\])/.test(from) ? from : '/')

export function LoginPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const from = localPath((useLocation().state as { from?: string } | null)?.from)
  const login = useLogin()
  const required = t('errors.required')
  const schema = z.object({ login: z.string().trim().min(1, required), password: z.string().min(1, required) })
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { login: '', password: '' } })
  const { setFocus } = form

  useEffect(() => setFocus('login'), [setFocus])

  const submit = form.handleSubmit((values) =>
    login.mutate(values, {
      onSuccess: () => void navigate(from, { replace: true }),
      onError: (error) => {
        const rest = applyServerErrors(form, error)
        if (rest) toast.error(rest)
      },
    }),
  )

  return (
    <div className="login-bg relative isolate flex min-h-dvh flex-col">
      <div aria-hidden className="login-grid absolute inset-0 -z-10" />

      <div className="flex justify-end gap-1 p-4">
        {/* Nobody is signed in yet, so the choice stays in this browser; signing in applies the account's own. */}
        <Button variant="ghost" onClick={() => void i18n.changeLanguage(i18n.language === 'ar' ? 'en' : 'ar')}>
          <LanguagesIcon aria-hidden />
          {t('common.language')}
        </Button>
        <ThemeToggle />
      </div>

      <main className="flex flex-1 items-center justify-center px-6 pb-20">
        <div className="login-in w-full max-w-sm">
          <div className="flex items-center gap-3">
            <BrandMark className="size-11 rounded-xl" />
            <span className="text-xl font-extrabold tracking-tight">{t('app.name')}</span>
          </div>

          <form
            noValidate
            onSubmit={submit}
            aria-busy={login.isPending}
            className="mt-8 flex flex-col gap-5 rounded-2xl border bg-card p-6 shadow-[var(--shadow-pop)] sm:p-7"
          >
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight">{t('auth.title')}</h1>
              <p className="mt-1 text-sm text-muted-foreground">{t('auth.subtitle')}</p>
            </div>
            <Field label={t('auth.login')} error={form.formState.errors.login?.message}>
              {(control) => (
                <Input
                  {...control}
                  {...form.register('login')}
                  dir="ltr"
                  className="login-field"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                />
              )}
            </Field>
            <Field label={t('auth.password')} error={form.formState.errors.password?.message}>
              {(control) => (
                <PasswordInput
                  {...control}
                  {...form.register('password')}
                  className="login-field"
                  autoComplete="current-password"
                />
              )}
            </Field>
            <Button
              type="submit"
              size="lg"
              className="mt-1 w-full disabled:opacity-80"
              disabled={login.isPending}
              loading={login.isPending}
            >
              {t('auth.signIn')}
            </Button>
          </form>
          <p className="mt-6 text-center text-xs text-muted-foreground">{t('common.appName')}</p>
        </div>
      </main>
    </div>
  )
}
