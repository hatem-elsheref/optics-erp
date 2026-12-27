import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRightIcon, CircleAlertIcon, KeyRoundIcon, StoreIcon, TimerIcon, UserIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { z } from 'zod'

import { applyServerErrors, errorMessage } from '@/api/errors'
import { ApiError } from '@/api/http'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { clockOf, useCountdown } from '@/lib/countdown'
import { useDocumentTitle } from '@/lib/documentTitle'

import { AuthAlert, AuthHeading, AuthLayout, ShopChip } from './AuthLayout'
import { ForgotSent } from './ForgotSent'
import { useRequestPasswordReset } from './hooks'
import { useShake } from './useShake'

/** After a request, another one for the same account waits this long. */
const RESEND_AFTER = 60

type Problem = { kind: 'throttled' } | { kind: 'other'; text: string }

/**
 * Forgot password. There is no e-mail: the shop's managers set a temporary password, so this sends them a request.
 * Unknown and known accounts get the same answer (never says which exist).
 */
export function ForgotPasswordPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('forgot.title'))
  const typed = (useLocation().state as { login?: string } | null)?.login ?? ''
  const request = useRequestPasswordReset()
  const wait = useCountdown()
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [formRef, shake] = useShake<HTMLFormElement>()
  const schema = z.object({ login: z.string().trim().min(1, t('errors.login_required')) })
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { login: typed } })
  const { setFocus } = form

  useEffect(() => {
    if (sentTo === null) setFocus('login')
  }, [setFocus, sentTo])

  const send = (login: string) => {
    if (request.isPending || wait.left > 0) return
    setProblem(null)
    request.mutate(login, {
      onSuccess: () => {
        setSentTo(login)
        wait.start(RESEND_AFTER)
      },
      onError: (error) => {
        shake()
        if (error instanceof ApiError && error.status === 429) {
          wait.start(error.retryAfter && error.retryAfter > 0 ? error.retryAfter : RESEND_AFTER)
          return setProblem({ kind: 'throttled' })
        }
        if (error instanceof ApiError && error.status === 402)
          return setProblem({ kind: 'other', text: errorMessage(error) })
        const rest = applyServerErrors(form, error)
        if (rest) setProblem({ kind: 'other', text: rest })
      },
    })
  }

  if (sentTo !== null) {
    return (
      <AuthLayout>
        <ForgotSent
          login={sentTo}
          resendIn={wait.left}
          resending={request.isPending}
          onResend={() => send(sentTo)}
          onOther={() => {
            form.reset({ login: '' })
            setSentTo(null)
          }}
        />
      </AuthLayout>
    )
  }

  return (
    <AuthLayout>
      <ShopChip />
      <AuthHeading
        icon={
          <span className="mb-5 grid size-12 place-items-center rounded-2xl bg-primary/12 text-primary">
            <KeyRoundIcon aria-hidden className="size-5.5" strokeWidth={1.9} />
          </span>
        }
        title={t('forgot.title')}
        lead={t('forgot.lead')}
      />

      <form
        ref={formRef}
        noValidate
        onSubmit={form.handleSubmit(({ login }) => send(login), shake)}
        aria-busy={request.isPending}
        className="mt-7 flex flex-col gap-5"
      >
        {problem?.kind === 'throttled' && (
          <AuthAlert tone="warning" icon={TimerIcon}>
            {wait.left > 0 ? (
              <>
                {t('forgot.throttled')} {t('auth.tryIn')}{' '}
                <span className="tabular-nums" dir="ltr">
                  {clockOf(wait.left)}
                </span>
              </>
            ) : (
              t('auth.tryNow')
            )}
          </AuthAlert>
        )}
        {problem?.kind === 'other' && <AuthAlert icon={CircleAlertIcon}>{problem.text}</AuthAlert>}
        <Field label={t('auth.login')} hint={t('forgot.loginHint')} error={form.formState.errors.login?.message}>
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
              enterKeyHint="send"
            />
          )}
        </Field>
        <Button
          type="submit"
          size="lg"
          className="h-11 w-full disabled:opacity-80"
          disabled={request.isPending || wait.left > 0}
          loading={request.isPending}
        >
          {t('forgot.send')}
        </Button>
      </form>

      <div className="mt-6 flex items-start gap-3 rounded-xl bg-muted/50 px-3.5 py-3 text-xs leading-relaxed text-muted-foreground">
        <StoreIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
        <p>{t('forgot.how')}</p>
      </div>

      <Button asChild variant="ghost" className="mt-6 w-full">
        <Link to="/login">
          <ArrowRightIcon aria-hidden className="ltr:rotate-180" />
          {t('forgot.back')}
        </Link>
      </Button>
    </AuthLayout>
  )
}
