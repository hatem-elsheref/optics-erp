import { zodResolver } from '@hookform/resolvers/zod'
import { GlobeIcon, LockIcon, UserIcon } from 'lucide-react'
import { useEffect, useId } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { useLocation, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'

import { applyServerErrors } from '@/api/errors'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { Switch } from '@/components/ui/switch'
import { useDocumentTitle } from '@/lib/documentTitle'

import { useLogin } from './hooks'
import { LoginBand, LoginBrand } from './LoginBrand'
import { LoginCorner } from './LoginCorner'
import { shopHost } from './shopHost'

/** Only a path of this app: `//host` and `/\\host` leave it. */
const localPath = (from: string | undefined) => (from && /^\/(?![/\\])/.test(from) ? from : '/')

const shop = shopHost(
  window.location.host,
  import.meta.env.DEV ? (import.meta.env.VITE_DEV_TENANT_ORIGIN as string | undefined) : undefined,
)

/**
 * Sign-in. Wide screens: the form on the start side, the brand panel (deep theme colour, lens drawing, what the
 * product does) on the end side. Phone: one column under a coloured band. Follows the chosen theme and mode.
 */
export function LoginPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('auth.title'))
  const navigate = useNavigate()
  const from = localPath((useLocation().state as { from?: string } | null)?.from)
  const login = useLogin()
  const required = t('errors.required')
  const schema = z.object({
    login: z.string().trim().min(1, required),
    password: z.string().min(1, required),
    remember: z.boolean(),
  })
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { login: '', password: '', remember: false } })
  const rememberId = useId()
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
    <div className="grid min-h-dvh bg-background lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex min-h-dvh flex-col">
        <LoginBand>
          <LoginCorner onBrand />
        </LoginBand>

        <header className="hidden justify-end px-8 pt-6 lg:flex xl:px-12">
          <LoginCorner />
        </header>

        <main className="relative -mt-5 flex flex-1 items-start justify-center rounded-t-[1.25rem] bg-background px-5 pt-8 pb-10 sm:items-center lg:mt-0 lg:rounded-none lg:px-8 lg:py-12">
          <div className="login-in w-full max-w-[24rem]">
            {shop && (
              <p className="mb-5 inline-flex max-w-full items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
                <GlobeIcon aria-hidden className="size-3.5 shrink-0" />
                <span className="sr-only">{t('auth.shopAt')}</span>
                <span dir="ltr" className="truncate">
                  {shop}
                </span>
              </p>
            )}
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{t('auth.welcome')}</h1>
            <p className="mt-1.5 text-sm text-muted-foreground">{t('auth.subtitle')}</p>

            <form noValidate onSubmit={submit} aria-busy={login.isPending} className="mt-8 flex flex-col gap-5">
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
                  />
                )}
              </Field>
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
              <Button
                type="submit"
                size="lg"
                className="mt-1 h-11 w-full disabled:opacity-80"
                disabled={login.isPending}
                loading={login.isPending}
              >
                {t('auth.signIn')}
              </Button>
            </form>
          </div>
        </main>

        <footer className="px-8 pb-6 text-center text-xs text-muted-foreground lg:hidden">{t('common.appName')}</footer>
      </div>

      <LoginBrand />
    </div>
  )
}
