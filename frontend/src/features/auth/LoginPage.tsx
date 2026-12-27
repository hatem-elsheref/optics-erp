import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'

import { applyServerErrors } from '@/api/errors'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

import { useLogin } from './hooks'

/** Only a path of this app: `//host` and `/\\host` leave it. */
const localPath = (from: string | undefined) => (from && /^\/(?![/\\])/.test(from) ? from : '/')

export function LoginPage() {
  const { t } = useTranslation()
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
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 p-6">
      <p className="text-muted-foreground">{t('common.appName')}</p>
      <form noValidate onSubmit={submit} className="flex w-full max-w-sm flex-col gap-4 rounded-lg border bg-card p-6">
        <h1 className="text-xl font-bold">{t('auth.title')}</h1>
        <Field label={t('auth.login')} error={form.formState.errors.login?.message}>
          {(control) => (
            <Input {...control} {...form.register('login')} dir="ltr" autoComplete="username" autoCapitalize="none" />
          )}
        </Field>
        <Field label={t('auth.password')} error={form.formState.errors.password?.message}>
          {(control) => (
            <Input
              {...control}
              {...form.register('password')}
              type="password"
              dir="ltr"
              autoComplete="current-password"
            />
          )}
        </Field>
        <Button type="submit" disabled={login.isPending}>
          {t('auth.signIn')}
        </Button>
      </form>
    </main>
  )
}
